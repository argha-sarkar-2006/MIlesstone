import { getAddress, keccak256, toBytes, type Hex } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { canonicalJson, keccak256Canonical } from "../../shared/canonical";
import { ApiError } from "../../shared/http/errors";
import { logger } from "../../shared/logger";
import { toDecimal, toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { addSeconds, midpointDate } from "../../shared/time";
import { record as auditRecord } from "../audit";
import {
  computeRulingDigest,
  DisputeTierOn,
  hasOnchainRole,
  milestoneLockDomain,
  MilestoneStatusOn,
  readEscrowSnapshot,
  readRulingDigestOnChain,
  readUsedNonce,
  recoverRulingSigner,
  rulingTypes,
  type RulingTypedMessage,
} from "../blockchain";
import { freezeEvidenceSnapshot } from "../evidence";

export async function assignArbiterToDispute(tx: Tx, disputeId: string, attempt = 1) {
  const dispute = await tx.dispute.findUnique({
    where: { id: disputeId },
    include: {
      escrow: { include: { participants: true } },
    },
  });
  if (!dispute || !["ARBITER_QUEUE", "ASSIGNED"].includes(dispute.status)) {
    return null;
  }

  const existingLive = await tx.arbiterAssignment.findFirst({
    where: { disputeId: dispute.id, activeKey: dispute.id },
  });
  if (existingLive) return existingLive;

  if (attempt > 3) {
    logger.error({ disputeId: dispute.id, attempt }, "arbiter.reassignLimit reached");
  }

  const candidates = await tx.$queryRaw<{
    id: string;
    user_id: string;
    wallet_address: string;
  }[]>`
    SELECT ap.id, ap.user_id, ap.wallet_address
      FROM arbiter_profile ap
     WHERE ap.status = 'ACTIVE'
       AND ap.on_chain_role_verified_at IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM platform_role_grant g
          WHERE g.user_id = ap.user_id AND g.role = 'ARBITER' AND g.status = 'ACTIVE'
       )
       AND (
         SELECT count(*) FROM arbiter_assignment a
          WHERE a.arbiter_profile_id = ap.id AND a.status IN ('OFFERED','ACCEPTED')
       ) < ap.max_active_cases
       AND ap.user_id <> ${dispute.escrow.createdById}::uuid
       AND NOT EXISTS (
         SELECT 1 FROM escrow_participant ep WHERE ep.escrow_id = ${dispute.escrowId}::uuid AND ep.user_id = ap.user_id
       )
       AND NOT EXISTS (
         SELECT 1 FROM arbiter_assignment p
          WHERE p.dispute_id = ${dispute.id}::uuid AND p.arbiter_profile_id = ap.id
       )
       AND ap.wallet_address NOT IN (
         SELECT wallet_address FROM escrow_participant WHERE escrow_id = ${dispute.escrowId}::uuid
       )
     ORDER BY ap.last_assigned_at ASC NULLS FIRST
     LIMIT 1
     FOR UPDATE SKIP LOCKED
  `;

  if (candidates.length === 0) {
    logger.warn({ disputeId: dispute.id }, "arbiter.poolExhausted");
    return null;
  }

  const cand = candidates[0];
  const now = new Date();
  const acceptSla = Number(process.env.ARBITER_ACCEPT_SLA_SECONDS ?? 120);
  const acceptDeadlineAt = addSeconds(now, acceptSla);

  const assignment = await tx.arbiterAssignment.create({
    data: {
      disputeId: dispute.id,
      arbiterProfileId: cand.id,
      arbiterUserId: cand.user_id,
      status: "OFFERED",
      activeKey: dispute.id,
      offeredAt: now,
      acceptDeadlineAt,
      assignedByType: "SYSTEM",
      assignedById: "SYSTEM:arbiter.assign",
    },
  });

  await tx.arbiterProfile.update({
    where: { id: cand.id },
    data: { lastAssignedAt: now },
  });

  await tx.dispute.update({
    where: { id: dispute.id },
    data: { status: "ASSIGNED", version: { increment: 1 } },
  });

  const dl = await tx.deadline.create({
    data: {
      kind: "ARBITER_ACCEPT",
      source: "POLICY",
      status: "PENDING",
      dedupeKey: `ARBITER_ACCEPT.${assignment.id}.1`,
      escrowId: dispute.escrowId,
      milestoneId: dispute.milestoneId,
      disputeId: dispute.id,
      subjectId: assignment.id,
      startsAt: now,
      dueAt: acceptDeadlineAt,
      actAt: acceptDeadlineAt,
      remindAt: midpointDate(now, acceptDeadlineAt),
    },
  });

  await enqueue(
    tx,
    {
      aggregateType: "deadline",
      aggregateId: dl.id,
      eventType: "deadline.fire",
      queue: QUEUES.DEADLINES,
      jobName: JOB_NAMES.DEADLINE_FIRE,
      dedupeKey: DedupeKeys.deadlineFire(dl.id, 1),
      payload: { deadlineId: dl.id },
      availableAt: acceptDeadlineAt,
    },
    { requestId: `assign_${assignment.id}`, actorType: "SYSTEM", actorId: "SYSTEM:arbiter.assign" }
  );

  await auditRecord(tx, {
    actorType: "SYSTEM",
    actorId: "SYSTEM:arbiter.assign",
    action: "arbiter.assigned",
    entityType: "arbiter_assignment",
    entityId: assignment.id,
    toState: "OFFERED",
    metadata: { escrowId: dispute.escrowId, disputeId: dispute.id },
  });

  return assignment;
}

export async function listMyArbiterCases(ctx: Ctx, tx: Tx, status?: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  return tx.arbiterAssignment.findMany({
    where: {
      arbiterUserId: ctx.actor.userId,
      ...(status ? { status: status as never } : {}),
    },
    include: {
      dispute: { include: { escrow: { select: { id: true, title: true } } } },
    },
    orderBy: { offeredAt: "desc" },
  });
}

export async function getArbiterCaseDetail(ctx: Ctx, tx: Tx, assignmentId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const assignment = await tx.arbiterAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      conflictDeclaration: true,
      dispute: {
        include: {
          escrow: {
            include: {
              participants: { include: { user: { select: { id: true, name: true } } } },
            },
          },
          milestone: true,
          offers: { orderBy: { proposedAt: "desc" } },
          aiReviews: { orderBy: { attempt: "desc" } },
          evidenceSnapshots: {
            orderBy: { version: "desc" },
            take: 1,
            include: { items: { include: { evidenceVersion: true } } },
          },
        },
      },
    },
  });
  if (!assignment || assignment.arbiterUserId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Assignment not found");
  }

  if (assignment.status === "OFFERED") {
    return {
      assignmentId: assignment.id,
      status: assignment.status,
      acceptDeadlineAt: assignment.acceptDeadlineAt.toISOString(),
      parties: assignment.dispute.escrow.participants.map((p) => ({
        role: p.role,
        name: p.user.name,
      })),
    };
  }

  return assignment;
}

export async function acceptArbiterCase(
  ctx: Ctx,
  tx: Tx,
  assignmentId: string,
  conflict: { hasConflict: boolean; statement: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const assignment = await tx.arbiterAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      arbiterProfile: true,
      dispute: { include: { escrow: { include: { deployment: true } } } },
    },
  });
  if (!assignment || assignment.arbiterUserId !== userId) {
    throw new ApiError("NOT_FOUND", "Assignment not found");
  }
  if (assignment.status !== "OFFERED") {
    throw new ApiError("INVALID_STATE", "Assignment is not OFFERED");
  }
  const now = new Date();
  if (now > assignment.acceptDeadlineAt) {
    throw new ApiError("ASSIGNMENT_EXPIRED", "Accept deadline has passed");
  }

  const dep = assignment.dispute.escrow.deployment;
  if (dep) {
    const holdsRole = await hasOnchainRole(
      getAddress(dep.address),
      "ARBITER",
      getAddress(assignment.arbiterProfile.walletAddress)
    );
    if (!holdsRole) {
      throw new ApiError("SIGNER_NOT_AUTHORIZED", "Arbiter wallet lacks on-chain ARBITER_ROLE");
    }
  }

  await tx.arbiterConflictDeclaration.create({
    data: {
      assignmentId: assignment.id,
      arbiterProfileId: assignment.arbiterProfileId,
      hasConflict: conflict.hasConflict,
      statement: conflict.statement,
    },
  });

  await tx.deadline.updateMany({
    where: { subjectId: assignment.id, kind: "ARBITER_ACCEPT", status: { in: ["PENDING", "REMINDED"] } },
    data: { status: "SATISFIED", closedAt: now, closeReason: "arbiter_responded" },
  });

  if (conflict.hasConflict) {
    await tx.arbiterAssignment.update({
      where: { id: assignment.id },
      data: { status: "CONFLICTED", activeKey: null, endedAt: now, endReason: "conflict_declared" },
    });
    await tx.dispute.update({
      where: { id: assignment.disputeId },
      data: { status: "ARBITER_QUEUE", version: { increment: 1 } },
    });
    await enqueue(
      tx,
      {
        aggregateType: "dispute",
        aggregateId: assignment.disputeId,
        eventType: "dispute.escalated",
        queue: QUEUES.MAINTENANCE,
        jobName: JOB_NAMES.ARBITER_ASSIGN,
        dedupeKey: DedupeKeys.arbiterAssign(assignment.disputeId, Math.floor(now.getTime() / 1000)),
        payload: { disputeId: assignment.disputeId, attempt: 2 },
      },
      { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: userId }
    );
    return { status: "CONFLICTED" };
  }

  const rulingSla = Number(process.env.ARBITER_RULING_SLA_SECONDS ?? 600);
  const rulingDeadlineAt = addSeconds(now, rulingSla);
  const updated = await tx.arbiterAssignment.update({
    where: { id: assignment.id },
    data: {
      status: "ACCEPTED",
      acceptedAt: now,
      rulingDeadlineAt,
    },
  });

  await tx.dispute.update({
    where: { id: assignment.disputeId },
    data: { status: "UNDER_REVIEW", version: { increment: 1 } },
  });

  const dl = await tx.deadline.create({
    data: {
      kind: "ARBITER_RULING",
      source: "POLICY",
      status: "PENDING",
      dedupeKey: `ARBITER_RULING.${assignment.id}.1`,
      escrowId: assignment.dispute.escrowId,
      milestoneId: assignment.dispute.milestoneId,
      disputeId: assignment.disputeId,
      subjectId: assignment.id,
      startsAt: now,
      dueAt: rulingDeadlineAt,
      actAt: rulingDeadlineAt,
      remindAt: midpointDate(now, rulingDeadlineAt),
    },
  });
  await enqueue(
    tx,
    {
      aggregateType: "deadline",
      aggregateId: dl.id,
      eventType: "deadline.fire",
      queue: QUEUES.DEADLINES,
      jobName: JOB_NAMES.DEADLINE_FIRE,
      dedupeKey: DedupeKeys.deadlineFire(dl.id, 1),
      payload: { deadlineId: dl.id },
      availableAt: rulingDeadlineAt,
    },
    { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: userId }
  );

  await auditRecord(
    tx,
    {
      action: "arbiter.accepted",
      entityType: "arbiter_assignment",
      entityId: assignment.id,
      fromState: "OFFERED",
      toState: "ACCEPTED",
      metadata: { escrowId: assignment.dispute.escrowId, disputeId: assignment.disputeId },
    },
    ctx
  );

  return { assignment: updated, rulingDueAt: rulingDeadlineAt.toISOString() };
}

export async function declineArbiterCase(
  ctx: Ctx,
  tx: Tx,
  assignmentId: string,
  reason: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const assignment = await tx.arbiterAssignment.findUnique({
    where: { id: assignmentId },
    include: { dispute: true },
  });
  if (!assignment || assignment.arbiterUserId !== userId) {
    throw new ApiError("NOT_FOUND", "Assignment not found");
  }
  if (assignment.status !== "OFFERED") {
    throw new ApiError("INVALID_STATE", "Only OFFERED assignments can be declined");
  }

  const now = new Date();
  await tx.arbiterAssignment.update({
    where: { id: assignment.id },
    data: { status: "DECLINED", activeKey: null, endedAt: now, endReason: reason },
  });
  await tx.dispute.update({
    where: { id: assignment.disputeId },
    data: { status: "ARBITER_QUEUE", version: { increment: 1 } },
  });
  await enqueue(
    tx,
    {
      aggregateType: "dispute",
      aggregateId: assignment.disputeId,
      eventType: "dispute.escalated",
      queue: QUEUES.MAINTENANCE,
      jobName: JOB_NAMES.ARBITER_ASSIGN,
      dedupeKey: DedupeKeys.arbiterAssign(assignment.disputeId, Math.floor(now.getTime() / 1000)),
      payload: { disputeId: assignment.disputeId, attempt: 2 },
    },
    { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: userId }
  );
  return { status: "DECLINED" };
}

export async function approveLateEvidenceException(
  ctx: Ctx,
  tx: Tx,
  assignmentId: string,
  input: { evidenceVersionId: string; reason: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const assignment = await tx.arbiterAssignment.findUnique({
    where: { id: assignmentId },
    include: { dispute: true },
  });
  if (!assignment || assignment.arbiterUserId !== userId || assignment.status !== "ACCEPTED") {
    throw new ApiError("FORBIDDEN", "Accepted assignment required");
  }
  const evVer = await tx.evidenceVersion.findUnique({
    where: { id: input.evidenceVersionId },
    include: { evidence: true },
  });
  if (!evVer || evVer.evidence.milestoneId !== assignment.dispute.milestoneId || evVer.status !== "VERIFIED") {
    throw new ApiError("EVIDENCE_NOT_VERIFIED", "Verified evidence for this dispute required");
  }

  const snap = await freezeEvidenceSnapshot(tx, {
    milestoneId: assignment.dispute.milestoneId,
    disputeId: assignment.disputeId,
    purpose: "ARBITRATION",
    actorType: "USER",
    actorId: userId,
  });

  const exc = await tx.lateEvidenceException.create({
    data: {
      disputeId: assignment.disputeId,
      evidenceVersionId: evVer.id,
      approvedById: userId,
      reason: input.reason,
      resultingSnapshotId: snap.id,
    },
  });

  return { exception: exc, snapshot: snap };
}

export async function draftArbitrationDecision(
  ctx: Ctx,
  tx: Tx,
  assignmentId: string,
  input: { freelancerAmountWei: bigint; reasonCodes: string[]; reasoning: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const assignment = await tx.arbiterAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      arbiterProfile: true,
      conflictDeclaration: true,
      dispute: {
        include: {
          escrow: { include: { deployment: true } },
          evidenceSnapshots: { where: { purpose: "ARBITRATION" }, orderBy: { version: "desc" }, take: 1 },
          aiReviews: { where: { purpose: "DISPUTE_ASSESSMENT" }, orderBy: { attempt: "desc" }, take: 1 },
          decisions: { orderBy: { version: "desc" }, take: 1 },
        },
      },
    },
  });

  if (!assignment || assignment.arbiterUserId !== userId) {
    throw new ApiError("NOT_FOUND", "Assignment not found");
  }
  if (assignment.status !== "ACCEPTED" || assignment.conflictDeclaration?.hasConflict !== false) {
    throw new ApiError("FORBIDDEN", "Assignment must be ACCEPTED with no conflict");
  }
  if (assignment.rulingDeadlineAt && new Date() > assignment.rulingDeadlineAt) {
    throw new ApiError("ASSIGNMENT_EXPIRED", "Ruling deadline has passed");
  }

  const dispute = assignment.dispute;
  const dep = dispute.escrow.deployment;
  if (!dep || dispute.escrow.onChainEscrowId === null) {
    throw new ApiError("INVALID_STATE", "Escrow not on-chain");
  }

  const snap = await readEscrowSnapshot(
    { address: getAddress(dep.address) },
    BigInt(toMoneyString(dispute.escrow.onChainEscrowId))
  );
  const chainMs = snap.milestones[dispute.milestoneIndex];
  if (
    snap.escrow.current !== dispute.milestoneIndex ||
    chainMs.status !== MilestoneStatusOn.Disputed ||
    snap.dispute?.tier !== DisputeTierOn.Arbitration
  ) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Milestone is not in Arbitration tier on-chain");
  }

  const frozen = chainMs.amount;
  if (input.freelancerAmountWei < 0n || input.freelancerAmountWei > frozen) {
    throw new ApiError("ALLOCATION_MISMATCH", "freelancerAmount exceeds frozen milestone balance");
  }
  const clientAmount = frozen - input.freelancerAmountWei;

  const latestSnap =
    dispute.evidenceSnapshots[0] ??
    (await freezeEvidenceSnapshot(tx, {
      milestoneId: dispute.milestoneId,
      disputeId: dispute.id,
      purpose: "ARBITRATION",
      actorType: "SYSTEM",
      actorId: "SYSTEM:decision.draft",
    }));

  const prevDecision = dispute.decisions[0];
  const nextVersion = (prevDecision?.version ?? 0) + 1;
  const rulingTtl = Number(process.env.RULING_TTL_SECONDS ?? 1800);
  const deadlineUnix = snap.blockTimestamp + BigInt(rulingTtl);
  const deadlineAt = new Date(Number(deadlineUnix) * 1000);
  const draftedAt = new Date().toISOString();

  const { randomUUID } = await import("node:crypto");
  const decisionId = randomUUID();
  const nonce = BigInt(keccak256(toBytes(`ruling.${decisionId}`)));
  const nonceUsed = await readUsedNonce(getAddress(dep.address), nonce);
  if (nonceUsed) {
    throw new ApiError("NONCE_USED", "Generated ruling nonce already used on-chain; retry draft");
  }

  const rulingDocument = {
    schema: "milestonelock.ruling.v1",
    decisionId,
    disputeId: dispute.id,
    chainId: dep.chainId,
    contract: dep.address.toLowerCase(),
    escrowId: toMoneyString(dispute.escrow.onChainEscrowId),
    milestoneIndex: dispute.milestoneIndex,
    frozenAmountWei: frozen.toString(),
    freelancerAmountWei: input.freelancerAmountWei.toString(),
    clientAmountWei: clientAmount.toString(),
    reasonCodes: input.reasonCodes,
    reasoning: input.reasoning,
    evidenceSnapshotId: latestSnap.id,
    evidenceSnapshotRoot: latestSnap.merkleRoot,
    aiReportHash: dispute.aiReviews[0]?.reportHash ?? dispute.aiReportHash ?? null,
    arbiterAddress: getAddress(assignment.arbiterProfile.walletAddress),
    draftedAt,
  };

  const rulingHash = keccak256Canonical(rulingDocument);
  const rulingMsg: RulingTypedMessage = {
    escrowId: BigInt(toMoneyString(dispute.escrow.onChainEscrowId)),
    milestoneId: BigInt(dispute.milestoneIndex),
    freelancerAmount: input.freelancerAmountWei,
    clientAmount,
    rulingHash,
    nonce,
    deadline: deadlineUnix,
    resolutionType: 1,
  };

  const localDigest = computeRulingDigest(
    { chainId: dep.chainId, address: getAddress(dep.address) },
    rulingMsg
  );
  const contractDigest = await readRulingDigestOnChain(getAddress(dep.address), rulingMsg);
  if (localDigest.toLowerCase() !== contractDigest.toLowerCase()) {
    throw new ApiError("INTERNAL", "Local EIP-712 rulingDigest does not match contract view");
  }

  await tx.arbitrationDecision.create({
    data: {
      id: decisionId,
      disputeId: dispute.id,
      assignmentId: assignment.id,
      arbiterProfileId: assignment.arbiterProfileId,
      evidenceSnapshotId: latestSnap.id,
      version: nextVersion,
      supersedesId: prevDecision?.id ?? null,
      status: "DRAFT",
      reasoning: input.reasoning,
      reasonCodes: input.reasonCodes,
      frozenAmount: toDecimal(frozen),
      freelancerAmount: toDecimal(input.freelancerAmountWei),
      clientAmount: toDecimal(clientAmount),
      chainId: dep.chainId,
      verifyingContract: dep.address.toLowerCase(),
      rulingEscrowId: toDecimal(rulingMsg.escrowId),
      rulingMilestoneId: dispute.milestoneIndex,
      rulingDocument,
      rulingHash,
      nonce: toDecimal(nonce),
      deadlineUnix,
      deadlineAt,
      resolutionType: "HUMAN_ARBITRATION",
      rulingDigest: localDigest,
      arbiterAddress: assignment.arbiterProfile.walletAddress.toLowerCase(),
    },
  });

  const domain = milestoneLockDomain({ chainId: dep.chainId, address: getAddress(dep.address) });
  return {
    decisionId,
    rulingHash,
    rulingDigest: localDigest,
    typedData: {
      domain,
      types: rulingTypes,
      primaryType: "Ruling",
      message: {
        escrowId: rulingMsg.escrowId.toString(),
        milestoneId: rulingMsg.milestoneId.toString(),
        freelancerAmount: rulingMsg.freelancerAmount.toString(),
        clientAmount: rulingMsg.clientAmount.toString(),
        rulingHash: rulingMsg.rulingHash,
        nonce: rulingMsg.nonce.toString(),
        deadline: rulingMsg.deadline.toString(),
        resolutionType: 1,
      },
    },
  };
}

export async function signArbitrationDecision(
  ctx: Ctx,
  tx: Tx,
  assignmentId: string,
  input: { decisionId: string; signature: Hex }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const decision = await tx.arbitrationDecision.findUnique({
    where: { id: input.decisionId },
    include: {
      assignment: { include: { arbiterProfile: true } },
      dispute: { include: { escrow: { include: { deployment: true } } } },
    },
  });
  if (
    !decision ||
    decision.assignmentId !== assignmentId ||
    decision.assignment.arbiterUserId !== userId
  ) {
    throw new ApiError("NOT_FOUND", "Decision draft not found");
  }
  if (decision.status !== "DRAFT") {
    throw new ApiError("INVALID_STATE", "Decision is not in DRAFT");
  }

  const dep = decision.dispute.escrow.deployment;
  if (!dep) throw new ApiError("INVALID_STATE", "Missing contract deployment");

  const rulingMsg: RulingTypedMessage = {
    escrowId: BigInt(toMoneyString(decision.rulingEscrowId)),
    milestoneId: BigInt(decision.rulingMilestoneId),
    freelancerAmount: BigInt(toMoneyString(decision.freelancerAmount)),
    clientAmount: BigInt(toMoneyString(decision.clientAmount)),
    rulingHash: decision.rulingHash as Hex,
    nonce: BigInt(toMoneyString(decision.nonce)),
    deadline: decision.deadlineUnix,
    resolutionType: 1,
  };

  const recovered = await recoverRulingSigner(
    { chainId: dep.chainId, address: getAddress(dep.address) },
    rulingMsg,
    input.signature
  ).catch(() => null);

  if (
    !recovered ||
    recovered.toLowerCase() !== decision.assignment.arbiterProfile.walletAddress.toLowerCase()
  ) {
    throw new ApiError("SIGNATURE_INVALID", "Arbiter EIP-712 signature does not match assigned arbiter");
  }

  const holdsRole = await hasOnchainRole(getAddress(dep.address), "ARBITER", recovered);
  if (!holdsRole) {
    throw new ApiError("SIGNER_NOT_AUTHORIZED", "Recovered address lacks ARBITER_ROLE on-chain");
  }

  const snap = await readEscrowSnapshot(
    { address: getAddress(dep.address) },
    BigInt(toMoneyString(decision.rulingEscrowId))
  );
  if (snap.dispute?.tier !== DisputeTierOn.Arbitration) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Dispute is not in Arbitration tier");
  }
  if (await readUsedNonce(getAddress(dep.address), rulingMsg.nonce)) {
    throw new ApiError("NONCE_USED", "Ruling nonce already used");
  }
  const minSignerWindow = BigInt(process.env.MIN_SIGNER_WINDOW_SECONDS ?? 600);
  const primarySla = BigInt(process.env.SIGNER_PRIMARY_SLA_SECONDS ?? 120);
  if (decision.deadlineUnix - snap.blockTimestamp < minSignerWindow + primarySla) {
    throw new ApiError("DEADLINE_TOO_CLOSE", "Ruling deadline is too close to execute");
  }

  const now = new Date();
  await tx.arbitrationDecision.update({
    where: { id: decision.id },
    data: {
      status: "FINAL",
      arbiterSignature: input.signature,
      signedAt: now,
      finalAt: now,
    },
  });

  await tx.arbiterAssignment.update({
    where: { id: decision.assignmentId },
    data: { status: "COMPLETED", activeKey: null, endedAt: now, endReason: "decision_signed" },
  });

  await tx.deadline.updateMany({
    where: { subjectId: decision.assignmentId, kind: "ARBITER_RULING", status: { in: ["PENDING", "REMINDED"] } },
    data: { status: "SATISFIED", closedAt: now, closeReason: "decision_signed" },
  });

  const instr = await tx.settlementInstruction.create({
    data: {
      escrowId: decision.dispute.escrowId,
      milestoneId: decision.dispute.milestoneId,
      disputeId: decision.disputeId,
      decisionId: decision.id,
      type: "HUMAN_ARBITRATION",
      source: "BACKEND_INITIATED",
      status: "PENDING_AUTHORIZATION",
      routedTier: "PRIMARY",
      rail: decision.dispute.escrow.rail,
      currency: decision.dispute.escrow.currency,
      frozenAmount: decision.frozenAmount,
      freelancerAmount: decision.freelancerAmount,
      clientAmount: decision.clientAmount,
      liveKey: decision.dispute.milestoneId,
      createdByType: "USER",
      createdById: userId,
    },
  });

  await tx.dispute.update({
    where: { id: decision.disputeId },
    data: { status: "SETTLEMENT_PENDING", version: { increment: 1 } },
  });
  await tx.milestone.update({
    where: { id: decision.dispute.milestoneId },
    data: { status: "SETTLEMENT_PENDING", version: { increment: 1 } },
  });

  const primaryDue = addSeconds(now, Number(primarySla));
  const dlPrimary = await tx.deadline.create({
    data: {
      kind: "SIGNER_PRIMARY",
      source: "POLICY",
      status: "PENDING",
      dedupeKey: `SIGNER_PRIMARY.${instr.id}.1`,
      escrowId: decision.dispute.escrowId,
      milestoneId: decision.dispute.milestoneId,
      disputeId: decision.disputeId,
      subjectId: instr.id,
      startsAt: now,
      dueAt: primaryDue,
      actAt: primaryDue,
    },
  });

  const dlExpiry = await tx.deadline.create({
    data: {
      kind: "RULING_EXPIRY",
      source: "CHAIN",
      status: "PENDING",
      dedupeKey: `RULING_EXPIRY.${instr.id}.${decision.deadlineUnix.toString()}`,
      escrowId: decision.dispute.escrowId,
      milestoneId: decision.dispute.milestoneId,
      disputeId: decision.disputeId,
      subjectId: instr.id,
      chainValue: toDecimal(decision.deadlineUnix),
      startsAt: now,
      dueAt: decision.deadlineAt,
      actAt: decision.deadlineAt,
    },
  });

  const meta = { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: userId };
  await enqueue(
    tx,
    {
      aggregateType: "deadline",
      aggregateId: dlPrimary.id,
      eventType: "deadline.fire",
      queue: QUEUES.DEADLINES,
      jobName: JOB_NAMES.DEADLINE_FIRE,
      dedupeKey: DedupeKeys.deadlineFire(dlPrimary.id, 1),
      payload: { deadlineId: dlPrimary.id },
      availableAt: primaryDue,
    },
    meta
  );
  await enqueue(
    tx,
    {
      aggregateType: "deadline",
      aggregateId: dlExpiry.id,
      eventType: "deadline.fire",
      queue: QUEUES.DEADLINES,
      jobName: JOB_NAMES.DEADLINE_FIRE,
      dedupeKey: DedupeKeys.deadlineFire(dlExpiry.id, 1),
      payload: { deadlineId: dlExpiry.id },
      availableAt: decision.deadlineAt,
    },
    meta
  );
  await enqueue(
    tx,
    {
      aggregateType: "settlement_instruction",
      aggregateId: instr.id,
      eventType: "arbitration.decision.signed",
      queue: QUEUES.MAINTENANCE,
      jobName: JOB_NAMES.SIGNER_ROUTE,
      dedupeKey: DedupeKeys.signerRoute(instr.id, "PRIMARY"),
      payload: { instructionId: instr.id, tier: "PRIMARY" },
    },
    meta
  );

  await auditRecord(
    tx,
    {
      actorAddress: recovered,
      action: "arbitration.decision.signed",
      entityType: "arbitration_decision",
      entityId: decision.id,
      fromState: "DRAFT",
      toState: "FINAL",
      metadata: {
        escrowId: decision.dispute.escrowId,
        disputeId: decision.disputeId,
        instructionId: instr.id,
        rulingDigest: decision.rulingDigest,
      },
    },
    ctx
  );

  return {
    decision: { id: decision.id, status: "FINAL" },
    settlementInstructionId: instr.id,
  };
}

export async function listMyArbiterDecisions(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  return tx.arbitrationDecision.findMany({
    where: { arbiterProfile: { userId: ctx.actor.userId } },
    orderBy: { createdAt: "desc" },
  });
}

export { canonicalJson };
