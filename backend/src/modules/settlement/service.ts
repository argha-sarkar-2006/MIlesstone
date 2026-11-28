import { getAddress, keccak256, toBytes, type Hex } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { record as auditRecord } from "../audit";
import {
  authorizationTypes,
  computeAuthorizationDigest,
  DisputeTierOn,
  eip712Target,
  hasOnchainRole,
  isDr1Deployment,
  milestoneLockDomain,
  MilestoneStatusOn,
  readEscrowSnapshot,
  readRulingDigestOnChain,
  readUsedNonce,
  recoverAuthorizationSigner,
  recoverRulingSigner,
  resolverAddress,
  type RulingTypedMessage,
} from "../blockchain";

async function buildVerificationChecklist(tx: Tx, instructionId: string, signerUserId: string) {
  const instr = await tx.settlementInstruction.findUnique({
    where: { id: instructionId },
    include: {
      decision: {
        include: {
          assignment: { include: { arbiterProfile: true } },
          evidenceSnapshot: true,
        },
      },
      dispute: true,
      escrow: { include: { deployment: true, participants: true } },
      milestone: true,
      authorizations: true,
    },
  });
  if (!instr || !instr.decision || !instr.escrow.deployment || instr.escrow.onChainEscrowId === null) {
    throw new ApiError("NOT_FOUND", "Settlement instruction not found");
  }
  const decision = instr.decision;
  const dep = instr.escrow.deployment;
  // Split deployment: rulings, nonces, digests and the ARBITER role live on the DisputeResolver,
  // which is also the EIP-712 verifyingContract.
  const resolver = resolverAddress(dep);
  const domainTarget = eip712Target(dep);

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

  const [snap, nonceUsed, contractRulingDigest] = await Promise.all([
    readEscrowSnapshot(dep, rulingMsg.escrowId),
    readUsedNonce(resolver, rulingMsg.nonce),
    readRulingDigestOnChain(resolver, rulingMsg),
  ]);

  const recoveredArbiter = decision.arbiterSignature
    ? await recoverRulingSigner(
        domainTarget,
        rulingMsg,
        decision.arbiterSignature as Hex
      ).catch(() => null)
    : null;
  const arbiterHasRole = recoveredArbiter
    ? await hasOnchainRole(resolver, "ARBITER", recoveredArbiter)
    : false;

  const isParty = instr.escrow.participants.some((p) => p.userId === signerUserId);
  const isCreator = instr.escrow.createdById === signerUserId;

  const minWindow = BigInt(process.env.MIN_SIGNER_WINDOW_SECONDS ?? 600);
  const chainMs = snap.milestones[decision.rulingMilestoneId];

  const checks = {
    identity: signerUserId !== decision.assignment.arbiterUserId && !isParty && !isCreator,
    assignedArbiterMatches:
      recoveredArbiter !== null &&
      recoveredArbiter.toLowerCase() === decision.assignment.arbiterProfile.walletAddress.toLowerCase(),
    arbiterHasOnchainRole: arbiterHasRole,
    finality: decision.status === "FINAL",
    snapshotHash:
      (decision.rulingDocument as { evidenceSnapshotRoot?: string }).evidenceSnapshotRoot ===
      decision.evidenceSnapshot.merkleRoot,
    arithmetic:
      BigInt(toMoneyString(decision.freelancerAmount)) +
        BigInt(toMoneyString(decision.clientAmount)) ===
      chainMs.amount,
    milestoneBalance:
      chainMs.status === MilestoneStatusOn.Disputed &&
      snap.dispute?.tier === DisputeTierOn.Arbitration,
    arbiterSig: recoveredArbiter !== null && contractRulingDigest.toLowerCase() === decision.rulingDigest.toLowerCase(),
    nonceUnused: !nonceUsed,
    deadlineOk: decision.deadlineUnix - snap.blockTimestamp >= minWindow,
  };

  return { instr, decision, dep, rulingMsg, checks, allGreen: Object.values(checks).every(Boolean) };
}

export async function listSignerSettlements(ctx: Ctx, tx: Tx, status?: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const profile = await tx.settlementSignerProfile.findUnique({
    where: { userId: ctx.actor.userId },
  });
  if (!profile || !profile.active) {
    throw new ApiError("SIGNER_NOT_AUTHORIZED", "Active settlement signer profile required");
  }

  return tx.settlementInstruction.findMany({
    where: {
      type: "HUMAN_ARBITRATION",
      status: (status as never) ?? "PENDING_AUTHORIZATION",
      ...(profile.tier === "BACKUP" ? { routedTier: "BACKUP" } : {}),
      decision: {
        assignment: { arbiterUserId: { not: ctx.actor.userId } },
      },
    },
    include: {
      dispute: true,
      decision: { select: { id: true, rulingHash: true, deadlineAt: true, arbiterAddress: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getSignerSettlementDetail(ctx: Ctx, tx: Tx, instructionId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const { instr, decision, checks, allGreen } = await buildVerificationChecklist(
    tx,
    instructionId,
    ctx.actor.userId
  );

  return {
    instruction: {
      id: instr.id,
      status: instr.status,
      routedTier: instr.routedTier,
      frozenAmountWei: toMoneyString(instr.frozenAmount),
      freelancerAmountWei: toMoneyString(instr.freelancerAmount),
      clientAmountWei: toMoneyString(instr.clientAmount),
      rail: instr.rail,
    },
    decision: {
      id: decision.id,
      rulingHash: decision.rulingHash,
      rulingDigest: decision.rulingDigest,
      arbiterAddress: getAddress(decision.arbiterAddress),
      deadlineAt: decision.deadlineAt.toISOString(),
      deadlineUnix: decision.deadlineUnix.toString(),
    },
    evidence: {
      snapshotRoot: decision.evidenceSnapshot.merkleRoot,
      onChainAnchoredRoot: instr.milestone.evidenceRoot,
    },
    previousAuthorizations: instr.authorizations,
    checklist: checks,
    allGreen,
  };
}

export async function getSignerTypedData(ctx: Ctx, tx: Tx, instructionId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const { instr, decision, dep, checks, allGreen } = await buildVerificationChecklist(
    tx,
    instructionId,
    ctx.actor.userId
  );
  if (instr.status !== "PENDING_AUTHORIZATION") {
    throw new ApiError("INVALID_STATE", "Instruction is not PENDING_AUTHORIZATION");
  }
  if (!checks.deadlineOk) {
    throw new ApiError("DEADLINE_TOO_CLOSE", "Ruling deadline window too short");
  }
  if (!allGreen) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Server verification checklist failed", {
      details: { checks },
    });
  }

  return {
    domain: milestoneLockDomain(eip712Target(dep)),
    types: authorizationTypes,
    primaryType: "SettlementAuthorization" as const,
    message: { rulingDigest: decision.rulingDigest as Hex },
  };
}

export async function authorizeSettlement(
  ctx: Ctx,
  tx: Tx,
  instructionId: string,
  signature: Hex
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const profile = await tx.settlementSignerProfile.findUnique({
    where: { userId },
  });
  if (!profile || !profile.active) {
    throw new ApiError("SIGNER_NOT_AUTHORIZED", "Active signer profile required");
  }

  const locked = await tx.$queryRaw<{ id: string; status: string; routed_tier: string }[]>`
    SELECT id, status, routed_tier FROM settlement_instruction WHERE id = ${instructionId}::uuid FOR UPDATE
  `;
  if (locked.length === 0) throw new ApiError("NOT_FOUND", "Instruction not found");
  if (locked[0].status === "AUTHORIZED" || locked[0].status === "SUBMITTED" || locked[0].status === "CONFIRMED") {
    throw new ApiError("ALREADY_AUTHORIZED", "Instruction already authorized");
  }
  if (locked[0].status !== "PENDING_AUTHORIZATION") {
    throw new ApiError("INVALID_STATE", `Instruction status is ${locked[0].status}`);
  }
  if (locked[0].routed_tier === "PRIMARY" && profile.tier !== "PRIMARY") {
    throw new ApiError("FORBIDDEN", "Instruction is currently routed to PRIMARY signers");
  }

  const { instr, decision, dep, rulingMsg, checks, allGreen } = await buildVerificationChecklist(
    tx,
    instructionId,
    userId
  );

  const recovered = await recoverAuthorizationSigner(
    eip712Target(dep),
    decision.rulingDigest as Hex,
    signature
  ).catch(() => null);

  if (!recovered || recovered.toLowerCase() !== profile.walletAddress.toLowerCase()) {
    throw new ApiError("SIGNATURE_INVALID", "SettlementAuthorization signature invalid");
  }
  if (recovered.toLowerCase() === decision.arbiterAddress.toLowerCase()) {
    throw new ApiError("SAME_SIGNER", "Settlement signer cannot share the arbiter address");
  }
  if (!checks.identity) {
    throw new ApiError("CONFLICT_OF_INTEREST", "Signer conflicts with arbiter, party, or creator");
  }

  const holdsRole = await hasOnchainRole(resolverAddress(dep), "SETTLEMENT_SIGNER", recovered);
  if (!holdsRole) {
    throw new ApiError("SIGNER_NOT_AUTHORIZED", "Recovered signer lacks SETTLEMENT_SIGNER_ROLE");
  }
  if (!allGreen) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Verification checklist failed", {
      details: { checks },
    });
  }

  const authDigest = computeAuthorizationDigest(
    eip712Target(dep),
    decision.rulingDigest as Hex
  );

  const authRow = await tx.settlementAuthorization.create({
    data: {
      instructionId: instr.id,
      decisionId: decision.id,
      signerUserId: userId,
      signerProfileId: profile.id,
      signerAddress: recovered.toLowerCase(),
      outcome: "AUTHORIZED",
      rulingDigest: decision.rulingDigest,
      authorizationDigest: authDigest,
      signature,
      checks,
      expiresAt: decision.deadlineAt,
    },
  });

  const now = new Date();
  await tx.settlementInstruction.update({
    where: { id: instr.id },
    data: { status: "AUTHORIZED", authorizedAt: now },
  });

  await tx.deadline.updateMany({
    where: {
      subjectId: instr.id,
      kind: { in: ["SIGNER_PRIMARY", "SIGNER_BACKUP"] },
      status: { in: ["PENDING", "REMINDED"] },
    },
    data: { status: "SATISFIED", closedAt: now, closeReason: "settlement_authorized" },
  });

  const dedupeKey = DedupeKeys.resolveDispute(instr.id);
  const rulingArg = {
    escrowId: rulingMsg.escrowId.toString(),
    milestoneId: rulingMsg.milestoneId.toString(),
    freelancerAmount: rulingMsg.freelancerAmount.toString(),
    clientAmount: rulingMsg.clientAmount.toString(),
    rulingHash: rulingMsg.rulingHash,
    nonce: rulingMsg.nonce.toString(),
    deadline: rulingMsg.deadline.toString(),
    resolutionType: 1,
  };

  await enqueue(
    tx,
    {
      aggregateType: "settlement_instruction",
      aggregateId: instr.id,
      eventType: "settlement.authorized",
      queue: QUEUES.CHAIN_RELAY_AUTOMATION,
      jobName: JOB_NAMES.TX_RESOLVE_DISPUTE,
      dedupeKey,
      payload: {
        deploymentId: dep.id,
        escrowId: instr.escrowId,
        milestoneIndex: decision.rulingMilestoneId,
        settlementInstructionId: instr.id,
        ruling: rulingArg,
        arbiterSig: decision.arbiterSignature,
        signerSig: signature,
      },
    },
    { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: userId }
  );

  await auditRecord(
    tx,
    {
      actorAddress: recovered,
      action: "settlement.authorized",
      entityType: "settlement_instruction",
      entityId: instr.id,
      fromState: "PENDING_AUTHORIZATION",
      toState: "AUTHORIZED",
      metadata: { escrowId: instr.escrowId, decisionId: decision.id },
    },
    ctx
  );

  return {
    authorization: authRow,
    instruction: { id: instr.id, status: "AUTHORIZED" },
  };
}

export async function rejectSettlement(
  ctx: Ctx,
  tx: Tx,
  instructionId: string,
  input: {
    reasonCode: "SIGNATURE" | "ARITHMETIC" | "EXPIRED" | "PROCEDURAL" | "EVIDENCE_MISMATCH";
    note: string;
  }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User required");
  const userId = ctx.actor.userId;
  const profile = await tx.settlementSignerProfile.findUnique({
    where: { userId },
  });
  if (!profile || !profile.active) {
    throw new ApiError("SIGNER_NOT_AUTHORIZED", "Active signer profile required");
  }

  const instr = await tx.settlementInstruction.findUnique({
    where: { id: instructionId },
    include: { decision: true, escrow: { include: { deployment: true } } },
  });
  if (!instr || !instr.decision || !instr.escrow.deployment) {
    throw new ApiError("NOT_FOUND", "Instruction not found");
  }
  if (instr.status !== "PENDING_AUTHORIZATION") {
    throw new ApiError("INVALID_STATE", "Instruction cannot be rejected in current status");
  }

  const dep = instr.escrow.deployment;
  const authDigest = keccak256(toBytes(`reject.${instr.id}.${input.reasonCode}`));
  await tx.settlementAuthorization.create({
    data: {
      instructionId: instr.id,
      decisionId: instr.decision.id,
      signerUserId: userId,
      signerProfileId: profile.id,
      signerAddress: profile.walletAddress,
      outcome: "REJECTED_INVALID",
      rulingDigest: instr.decision.rulingDigest,
      authorizationDigest: authDigest,
      checks: { reasonCode: input.reasonCode, depId: dep.id },
      reason: input.note,
      expiresAt: instr.decision.deadlineAt,
    },
  });

  await tx.settlementInstruction.update({
    where: { id: instr.id },
    data: { status: "REJECTED", liveKey: null, failureReason: `${input.reasonCode}: ${input.note}` },
  });
  await tx.arbitrationDecision.update({
    where: { id: instr.decision.id },
    data: { status: "SUPERSEDED", supersededAt: new Date() },
  });
  await tx.milestone.update({
    where: { id: instr.milestoneId },
    data: { status: "DISPUTED", version: { increment: 1 } },
  });
  if (instr.disputeId) {
    await tx.dispute.update({
      where: { id: instr.disputeId },
      data: { status: "UNDER_REVIEW", version: { increment: 1 } },
    });
  }

  await auditRecord(
    tx,
    {
      action: "settlement.rejected",
      entityType: "settlement_instruction",
      entityId: instr.id,
      fromState: "PENDING_AUTHORIZATION",
      toState: "REJECTED",
      reason: input.note,
      metadata: { escrowId: instr.escrowId, reasonCode: input.reasonCode },
    },
    ctx
  );

  return { status: "REJECTED" };
}

export async function getSettlementExecutionBundle(ctx: Ctx, tx: Tx, settlementId: string) {
  void ctx;
  const instr = await tx.settlementInstruction.findUnique({
    where: { id: settlementId },
    include: {
      decision: true,
      escrow: { include: { deployment: true } },
      authorizations: { where: { outcome: "AUTHORIZED" }, take: 1 },
    },
  });
  if (!instr || !instr.decision || !instr.escrow.deployment) {
    throw new ApiError("NOT_FOUND", "Settlement instruction not found");
  }
  if (!["AUTHORIZED", "SUBMITTED", "CONFIRMED"].includes(instr.status) || !instr.authorizations[0]) {
    throw new ApiError("INVALID_STATE", "Settlement instruction is not authorized yet");
  }
  const dep = instr.escrow.deployment;
  if (isDr1Deployment(dep)) {
    throw new ApiError(
      "FEATURE_DISABLED",
      "resolveDispute always reverts on this legacy deployment (DR-1); settlement execution is disabled."
    );
  }
  const d = instr.decision;
  // resolveDispute lives on the DisputeResolver; pre-check its global nonce so a spent ruling
  // is not handed out for (re)submission.
  const resolver = resolverAddress(dep);
  const nonce = BigInt(toMoneyString(d.nonce));
  if (await readUsedNonce(resolver, nonce)) {
    throw new ApiError("NONCE_USED", "Ruling nonce already used on-chain; settlement already executed");
  }
  return {
    contract: resolver,
    functionName: "resolveDispute" as const,
    chainId: dep.chainId,
    ruling: {
      escrowId: toMoneyString(d.rulingEscrowId),
      milestoneId: d.rulingMilestoneId.toString(),
      freelancerAmount: toMoneyString(d.freelancerAmount),
      clientAmount: toMoneyString(d.clientAmount),
      rulingHash: d.rulingHash,
      nonce: toMoneyString(d.nonce),
      deadline: d.deadlineUnix.toString(),
      resolutionType: 1,
    },
    arbiterSig: d.arbiterSignature,
    signerSig: instr.authorizations[0].signature,
  };
}
