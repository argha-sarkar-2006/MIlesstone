import {
  decodeFunctionData,
  parseEventLogs,
  type Address,
  type Hex,
  type Log,
} from "viem";
import type { ContractDeployment, Prisma } from "@prisma/client";
import { withSystem, type Tx } from "../../shared/db/context";
import { getRedis } from "../../shared/http/ratelimit";
import { logger } from "../../shared/logger";
import { toDecimal, toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { addSeconds, fromChainUnix, midpointDate } from "../../shared/time";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";
import { disputeResolverAbi } from "../../generated/disputeResolver";
import { evidenceRegistryAbi } from "../../generated/evidenceRegistry";
import { insertAuditLog } from "../audit/repo";
import { getPublicClient } from "./clients";
import { deploymentAddresses, isDr1Deployment, listAllDeployments } from "./deployments";
import { readEscrowSnapshot } from "./reads";
import { roleNameFromHash, type OnchainRoleKey } from "./roles";

type VaultEvent = ReturnType<typeof parseEventLogs<typeof milestoneEscrowAbi>>[number];
type ResolverEvent = ReturnType<typeof parseEventLogs<typeof disputeResolverAbi>>[number];
type RegistryEvent = ReturnType<typeof parseEventLogs<typeof evidenceRegistryAbi>>[number];

/** Which contract of the split deployment emitted the log. Legacy single-contract deployments are all "vault". */
type EventSource = "vault" | "resolver" | "registry";
type ParsedEvent = (VaultEvent | ResolverEvent | RegistryEvent) & { source: EventSource };

/**
 * onchain_role has no contract column, so each role is mirrored only from the contract that owns it.
 * AUTOMATION/PAUSER/DEFAULT_ADMIN also exist on the resolver/registry; those grants are kept in chain_event only.
 */
const ROLE_OWNER: Record<OnchainRoleKey, EventSource> = {
  DEFAULT_ADMIN: "vault",
  PAUSER: "vault",
  AUTOMATION: "vault",
  ARBITER: "resolver",
  SETTLEMENT_SIGNER: "resolver",
  EVIDENCE_ANCHOR: "registry",
};

const logKey = (l: { transactionHash: Hex | null; logIndex: number | null }) => `${l.transactionHash}:${l.logIndex}`;

/**
 * Decode each log with the ABI of the contract that emitted it. A legacy deployment (no resolver registered,
 * e.g. 0xb68B…) emitted dispute and evidence events from the vault itself, so its vault logs fall back to the
 * resolver and registry ABIs (identical event signatures).
 */
function decodeDeploymentLogs(dep: ContractDeployment, rawLogs: Log[]): ParsedEvent[] {
  const vault = dep.address.toLowerCase();
  const resolver = dep.disputeResolverAddress?.toLowerCase() ?? null;
  const registry = dep.evidenceRegistryAddress?.toLowerCase() ?? null;
  const legacy = !resolver;
  const from = (addr: string | null) => (addr ? rawLogs.filter((l) => l.address.toLowerCase() === addr) : []);
  const tag = <T extends VaultEvent | ResolverEvent | RegistryEvent>(evs: T[], source: EventSource) =>
    evs.map((e) => Object.assign(e, { source }));

  const vaultLogs = from(vault);
  const out: ParsedEvent[] = tag(parseEventLogs({ abi: milestoneEscrowAbi, logs: vaultLogs, strict: true }), "vault");

  if (legacy) {
    const seen = new Set(out.map(logKey));
    const rest = vaultLogs.filter((l) => !seen.has(logKey(l)));
    const legacyDisputes = parseEventLogs({ abi: disputeResolverAbi, logs: rest, strict: true });
    for (const e of legacyDisputes) seen.add(logKey(e));
    out.push(...tag(legacyDisputes, "vault"));
    out.push(
      ...tag(
        parseEventLogs({ abi: evidenceRegistryAbi, logs: rest.filter((l) => !seen.has(logKey(l))), strict: true }),
        "vault"
      )
    );
  } else {
    out.push(...tag(parseEventLogs({ abi: disputeResolverAbi, logs: from(resolver), strict: true }), "resolver"));
    out.push(...tag(parseEventLogs({ abi: evidenceRegistryAbi, logs: from(registry), strict: true }), "registry"));
  }
  return out;
}

function serializeArgs(args: Record<string, unknown>): Prisma.InputJsonObject {
  return JSON.parse(
    JSON.stringify(args, (_k, v) => {
      if (typeof v === "bigint") return v.toString();
      if (typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v)) return v.toLowerCase();
      return v;
    })
  );
}

async function resolveActorUserId(tx: Tx, address: string | null | undefined): Promise<string | null> {
  if (!address) return null;
  const link = await tx.walletLink.findUnique({
    where: { address: address.toLowerCase() },
    select: { userId: true },
  });
  return link?.userId ?? null;
}

async function recordChainAudit(
  tx: Tx,
  args: {
    actorAddress?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    fromState?: string | null;
    toState?: string | null;
    reason?: string | null;
    txHash: string;
    logIndex: number;
    escrowId?: string | null;
  }
) {
  const userId = await resolveActorUserId(tx, args.actorAddress);
  await insertAuditLog(tx, {
    actorType: userId ? "USER" : "CHAIN",
    actorId: userId ?? `CHAIN:${(args.actorAddress ?? "0x0").toLowerCase()}`,
    actorAddress: args.actorAddress ?? null,
    action: args.action,
    entityType: args.entityType,
    entityId: args.entityId,
    fromState: args.fromState ?? null,
    toState: args.toState ?? null,
    reason: args.reason ?? null,
    chainTxHash: args.txHash,
    chainLogIndex: args.logIndex,
    metadata: args.escrowId ? { escrowId: args.escrowId } : undefined,
  });
}

async function resolveEscrowByChainId(
  tx: Tx,
  dep: ContractDeployment,
  chainEscrowId: bigint
) {
  return tx.escrow.findFirst({
    where: {
      chainId: dep.chainId,
      contractAddress: dep.address.toLowerCase(),
      onChainEscrowId: toDecimal(chainEscrowId),
    },
    include: {
      milestones: { orderBy: { index: "asc" } },
      participants: true,
    },
  });
}

async function handleEscrowCreated(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as {
    id: bigint;
    client: Address;
    freelancer: Address;
    total: bigint;
    milestoneCount: bigint;
  };
  const clientAddr = args.client.toLowerCase();
  const freelancerAddr = args.freelancer.toLowerCase();

  let intent = await tx.chainIntent.findFirst({
    where: { txHash: txHash.toLowerCase(), action: "CREATE_ESCROW" },
  });

  if (!intent) {
    const chainTx = await getPublicClient().getTransaction({ hash: txHash }).catch(() => null);
    if (chainTx) {
      intent = await tx.chainIntent.findFirst({
        where: {
          deploymentId: dep.id,
          action: "CREATE_ESCROW",
          walletAddress: clientAddr,
          data: chainTx.input,
          status: { in: ["PREPARED", "SUBMITTED", "EXPIRED", "ABANDONED"] },
        },
        orderBy: { createdAt: "desc" },
      });
    }
  }

  let escrow = intent?.escrowId
    ? await tx.escrow.findUnique({
        where: { id: intent.escrowId },
        include: { milestones: { orderBy: { index: "asc" } }, participants: true },
      })
    : null;

  if (!escrow) {
    const snap = await readEscrowSnapshot(dep, args.id, ev.blockNumber!).catch(
      () => null
    );
    if (snap) {
      const candidates = await tx.escrow.findMany({
        where: {
          status: "AWAITING_FUNDING",
          deploymentId: dep.id,
          clientAddress: clientAddr,
          totalAmount: toDecimal(args.total),
          milestoneCount: Number(args.milestoneCount),
        },
        include: { milestones: { orderBy: { index: "asc" } }, participants: true },
      });
      if (candidates.length === 1) escrow = candidates[0];
    }
  }

  if (!escrow) {
    await tx.chainEvent.update({
      where: { id: chainEventId },
      data: { status: "UNMATCHED" },
    });
    return null;
  }

  if (escrow.onChainEscrowId !== null) {
    return escrow.id;
  }

  await tx.escrow.update({
    where: { id: escrow.id },
    data: {
      chainId: dep.chainId,
      contractAddress: dep.address.toLowerCase(),
      onChainEscrowId: toDecimal(args.id),
      onChainStatus: "OPEN",
      onChainCurrentIndex: 0,
      clientAddress: clientAddr,
      freelancerAddress: freelancerAddr === "0x0000000000000000000000000000000000000000" ? null : freelancerAddr,
      gracePeriodSec: dep.gracePeriodSec,
      negotiationWindowSec: dep.negotiationWindowSec,
      fundingFingerprint: null,
      fundingTxHash: txHash.toLowerCase(),
      fundedAt: blockTimestamp,
      status: "AWAITING_ACCEPTANCE",
      version: { increment: 1 },
    },
  });

  await tx.payment.updateMany({
    where: { escrowId: escrow.id, kind: "FUNDING", status: "CREATED" },
    data: {
      status: "FUNDED",
      sourceChainEventId: chainEventId,
      payerAddress: clientAddr,
      fundedAt: blockTimestamp,
    },
  });

  if (intent) {
    await tx.chainIntent.update({
      where: { id: intent.id },
      data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
    });
  }

  await recordChainAudit(tx, {
    actorAddress: clientAddr,
    action: "escrow.funded",
    entityType: "escrow",
    entityId: escrow.id,
    fromState: escrow.status,
    toState: "AWAITING_ACCEPTANCE",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  await enqueue(
    tx,
    {
      aggregateType: "escrow",
      aggregateId: escrow.id,
      eventType: "escrow.funded",
      queue: QUEUES.WEBHOOKS,
      jobName: JOB_NAMES.WEBHOOK_FANOUT,
      dedupeKey: DedupeKeys.webhookFanout(chainEventId),
      payload: { escrowId: escrow.id, chainEventId, eventType: "escrow.funded" },
    },
    { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: clientAddr }
  );

  return escrow.id;
}

async function handleEscrowAccepted(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; freelancer: Address };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;

  const flAddr = args.freelancer.toLowerCase();
  const existingFl = escrow.participants.find((p) => p.role === "FREELANCER");
  const participantMismatch =
    Boolean(existingFl) && (existingFl!.walletAddress?.toLowerCase() ?? "") !== flAddr;

  await tx.escrow.update({
    where: { id: escrow.id },
    data: {
      status: "ACTIVE",
      onChainStatus: "ACTIVE",
      freelancerAddress: flAddr,
      participantMismatch,
      acceptedAt: escrow.acceptedAt ?? blockTimestamp,
      version: { increment: 1 },
    },
  });

  await tx.chainIntent.updateMany({
    where: { escrowId: escrow.id, action: "ACCEPT", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  await recordChainAudit(tx, {
    actorAddress: flAddr,
    action: "escrow.accepted",
    entityType: "escrow",
    entityId: escrow.id,
    fromState: escrow.status,
    toState: "ACTIVE",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleMilestoneStarted(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  _chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; deadline: bigint };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const idx = Number(args.milestoneId);
  const milestone = escrow.milestones.find((m) => m.index === idx);
  if (!milestone) return escrow.id;

  const dueAt = fromChainUnix(args.deadline);
  const actAt = addSeconds(dueAt, dep.gracePeriodSec + 1);
  const remindAt = midpointDate(blockTimestamp, dueAt);

  if (milestone.status === "PENDING") {
    await tx.milestone.update({
      where: { id: milestone.id },
      data: {
        status: "IN_PROGRESS",
        onChainStatus: "PENDING",
        startedAt: milestone.startedAt ?? blockTimestamp,
        workDeadlineAt: milestone.workDeadlineAt ?? dueAt,
        currentDeadlineAt: dueAt,
        version: { increment: 1 },
      },
    });
  }

  await tx.escrow.update({
    where: { id: escrow.id },
    data: {
      onChainCurrentIndex: idx,
      status: idx > 0 && escrow.status === "ACTIVE" ? "PARTIALLY_SETTLED" : escrow.status,
    },
  });

  if (idx > 0) {
    await tx.payment.updateMany({
      where: { escrowId: escrow.id, kind: "FUNDING", status: "FUNDED" },
      data: { status: "PARTIALLY_SETTLED" },
    });
  }

  const dedupeKey = `WORK_DEADLINE.${milestone.id}.${args.deadline.toString()}`;
  const existingDl = await tx.deadline.findUnique({ where: { dedupeKey } });
  if (!existingDl) {
    const dl = await tx.deadline.create({
      data: {
        kind: "WORK_DEADLINE",
        source: "CHAIN",
        status: "PENDING",
        dedupeKey,
        escrowId: escrow.id,
        milestoneId: milestone.id,
        chainValue: toDecimal(args.deadline),
        startsAt: blockTimestamp,
        dueAt,
        actAt,
        remindAt,
      },
    });
    const meta = { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" };
    await enqueue(
      tx,
      {
        aggregateType: "deadline",
        aggregateId: dl.id,
        eventType: "deadline.remind",
        queue: QUEUES.DEADLINES,
        jobName: JOB_NAMES.DEADLINE_REMIND,
        dedupeKey: DedupeKeys.deadlineRemind(dl.id),
        payload: { deadlineId: dl.id },
        availableAt: remindAt,
      },
      meta
    );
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
        availableAt: addSeconds(actAt, 2),
      },
      meta
    );
  }

  await recordChainAudit(tx, {
    action: "milestone.started",
    entityType: "milestone",
    entityId: milestone.id,
    toState: "IN_PROGRESS",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleProofSubmitted(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; cid: string; reviewDeadline: bigint };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const idx = Number(args.milestoneId);
  const milestone = escrow.milestones.find((m) => m.index === idx);
  if (!milestone) return escrow.id;

  const reviewDue = fromChainUnix(args.reviewDeadline);
  const reviewAct = addSeconds(reviewDue, 1);
  const reviewRemind = midpointDate(blockTimestamp, reviewDue);

  await tx.milestone.update({
    where: { id: milestone.id },
    data: {
      status: "SUBMITTED",
      onChainStatus: "SUBMITTED",
      proofCid: args.cid,
      reviewDeadlineAt: milestone.reviewDeadlineAt ?? reviewDue,
      version: { increment: 1 },
    },
  });

  await tx.deadline.updateMany({
    where: { milestoneId: milestone.id, kind: "WORK_DEADLINE", status: { in: ["PENDING", "REMINDED"] } },
    data: { status: "SATISFIED", closedAt: blockTimestamp, closeReason: "proof_submitted" },
  });

  const sub = await tx.milestoneSubmission.findFirst({
    where: { milestoneId: milestone.id },
    orderBy: { attempt: "desc" },
  });
  let subMatched = false;
  if (sub && sub.status === "PREPARED") {
    subMatched = sub.manifestCid === args.cid;
    await tx.milestoneSubmission.update({
      where: { id: sub.id },
      data: {
        status: subMatched ? "ON_CHAIN" : "ON_CHAIN_UNMATCHED",
        onChainCid: args.cid,
        cidMatchesManifest: subMatched,
        submittedAt: blockTimestamp,
        reviewDeadlineAt: reviewDue,
        proofChainEventId: chainEventId,
      },
    });
  }

  await tx.chainIntent.updateMany({
    where: { milestoneId: milestone.id, action: "SUBMIT_PROOF", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  const dlDedupe = `REVIEW_DEADLINE.${milestone.id}.${args.reviewDeadline.toString()}`;
  if (!(await tx.deadline.findUnique({ where: { dedupeKey: dlDedupe } }))) {
    const dl = await tx.deadline.create({
      data: {
        kind: "REVIEW_DEADLINE",
        source: "CHAIN",
        status: "PENDING",
        dedupeKey: dlDedupe,
        escrowId: escrow.id,
        milestoneId: milestone.id,
        chainValue: toDecimal(args.reviewDeadline),
        startsAt: blockTimestamp,
        dueAt: reviewDue,
        actAt: reviewAct,
        remindAt: reviewRemind,
      },
    });
    const meta = { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" };
    await enqueue(
      tx,
      {
        aggregateType: "deadline",
        aggregateId: dl.id,
        eventType: "deadline.remind",
        queue: QUEUES.DEADLINES,
        jobName: JOB_NAMES.DEADLINE_REMIND,
        dedupeKey: DedupeKeys.deadlineRemind(dl.id),
        payload: { deadlineId: dl.id },
        availableAt: reviewRemind,
      },
      meta
    );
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
        availableAt: addSeconds(reviewAct, 2),
      },
      meta
    );
  }

  const meta = { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" };
  await enqueue(
    tx,
    {
      aggregateType: "milestone",
      aggregateId: milestone.id,
      eventType: "evidence.snapshot",
      queue: QUEUES.EVIDENCE,
      jobName: JOB_NAMES.EVIDENCE_SNAPSHOT,
      dedupeKey: DedupeKeys.evidenceSnapshot(milestone.id, "AUTO_RELEASE_CHECK", 1),
      payload: { milestoneId: milestone.id, purpose: "AUTO_RELEASE_CHECK", submissionId: sub?.id ?? null },
    },
    meta
  );

  if (
    process.env.AUTO_RESOLVE_ENABLED === "true" &&
    escrow.autoResolveEnabled &&
    milestone.criteriaStructured &&
    sub &&
    subMatched
  ) {
    const existingAi = await tx.aIReview.findUnique({
      where: {
        milestoneId_purpose_attempt: {
          milestoneId: milestone.id,
          purpose: "CLIENT_SILENCE_CHECK",
          attempt: 1,
        },
      },
    });
    if (!existingAi) {
      const review = await tx.aIReview.create({
        data: {
          milestoneId: milestone.id,
          submissionId: sub.id,
          purpose: "CLIENT_SILENCE_CHECK",
          attempt: 1,
          status: "QUEUED",
          requestedModel: process.env.AI_MODEL ?? "claude-opus-4-5",
          promptVersion: process.env.AI_PROMPT_VERSION ?? "review-v1",
        },
      });
      await enqueue(
        tx,
        {
          aggregateType: "ai_review",
          aggregateId: review.id,
          eventType: "ai.silenceCheck",
          queue: QUEUES.AI_REVIEW,
          jobName: JOB_NAMES.AI_SILENCE_CHECK,
          dedupeKey: DedupeKeys.aiSilenceCheck(review.id),
          payload: { aiReviewId: review.id },
        },
        meta
      );
    }
  }

  await recordChainAudit(tx, {
    actorAddress: escrow.freelancerAddress,
    action: "milestone.submitted",
    entityType: "milestone",
    entityId: milestone.id,
    fromState: milestone.status,
    toState: "SUBMITTED",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleMilestoneApproved(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; amount: bigint };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const idx = Number(args.milestoneId);
  const milestone = escrow.milestones.find((m) => m.index === idx);
  if (!milestone) return escrow.id;

  await tx.milestone.update({
    where: { id: milestone.id },
    data: {
      status: "SETTLED",
      onChainStatus: "RELEASED",
      releasedAmount: toDecimal(args.amount),
      outcome: "CLIENT_APPROVED",
      settledAt: blockTimestamp,
      version: { increment: 1 },
    },
  });

  await tx.milestoneSubmission.updateMany({
    where: { milestoneId: milestone.id, status: { in: ["ON_CHAIN", "ON_CHAIN_UNMATCHED"] } },
    data: { status: "APPROVED", decidedAt: blockTimestamp },
  });

  await tx.deadline.updateMany({
    where: {
      milestoneId: milestone.id,
      kind: { in: ["REVIEW_DEADLINE", "CLIENT_SILENCE_ESCALATION"] },
      status: { in: ["PENDING", "REMINDED"] },
    },
    data: { status: "SATISFIED", closedAt: blockTimestamp, closeReason: "client_approved" },
  });

  await tx.dispute.updateMany({
    where: { milestoneId: milestone.id, origin: "FREELANCER_REQUEST", status: "OPENED" },
    data: { status: "CLOSED", closedAt: blockTimestamp, closeReason: "resolved_without_onchain_dispute" },
  });

  const instr = await tx.settlementInstruction.create({
    data: {
      escrowId: escrow.id,
      milestoneId: milestone.id,
      type: "CLIENT_APPROVAL",
      source: "CHAIN_OBSERVED",
      status: "CONFIRMED",
      rail: escrow.rail,
      currency: escrow.currency,
      frozenAmount: toDecimal(args.amount),
      freelancerAmount: toDecimal(args.amount),
      clientAmount: toDecimal(0n),
      createdByType: "CHAIN",
      resultChainEventId: chainEventId,
      confirmedAt: blockTimestamp,
    },
  });

  if (escrow.freelancerAddress) {
    const fl = escrow.participants.find((p) => p.role === "FREELANCER");
    await tx.payment.create({
      data: {
        deploymentId: dep.id,
        escrowId: escrow.id,
        milestoneId: milestone.id,
        settlementInstructionId: instr.id,
        kind: "RELEASE",
        rail: escrow.rail,
        currency: escrow.currency,
        isTestnet: escrow.isTestnet,
        amount: toDecimal(args.amount),
        status: "CREDITED",
        payeeAddress: escrow.freelancerAddress,
        payeeUserId: fl?.userId ?? null,
        sourceChainEventId: chainEventId,
        creditedAt: blockTimestamp,
      },
    });
  }

  await tx.chainIntent.updateMany({
    where: { milestoneId: milestone.id, action: "APPROVE", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  await recordChainAudit(tx, {
    actorAddress: escrow.clientAddress,
    action: "milestone.approved",
    entityType: "milestone",
    entityId: milestone.id,
    fromState: milestone.status,
    toState: "SETTLED",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleMilestoneRejectedAndFollowUp(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex,
  siblings: ParsedEvent[]
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; reason: string; rejections: number };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const idx = Number(args.milestoneId);
  const milestone = escrow.milestones.find((m) => m.index === idx);
  if (!milestone) return escrow.id;

  const rejCount = Number(args.rejections);
  await tx.deadline.updateMany({
    where: {
      milestoneId: milestone.id,
      kind: { in: ["REVIEW_DEADLINE", "CLIENT_SILENCE_ESCALATION"] },
      status: { in: ["PENDING", "REMINDED"] },
    },
    data: { status: "SATISFIED", closedAt: blockTimestamp, closeReason: "client_rejected" },
  });

  if (rejCount === 1) {
    const rev = siblings.find((s) => s.eventName === "RevisionGranted");
    const newDeadlineUnix = rev ? (rev.args as { newDeadline: bigint }).newDeadline : 0n;
    const dueAt = newDeadlineUnix > 0n ? fromChainUnix(newDeadlineUnix) : addSeconds(blockTimestamp, escrow.workWindowSec);
    const actAt = addSeconds(dueAt, dep.gracePeriodSec + 1);
    const remindAt = midpointDate(blockTimestamp, dueAt);

    await tx.milestone.update({
      where: { id: milestone.id },
      data: {
        status: "REVISION_REQUESTED",
        onChainStatus: "PENDING",
        rejections: 1,
        revisionDeadlineAt: milestone.revisionDeadlineAt ?? dueAt,
        currentDeadlineAt: dueAt,
        version: { increment: 1 },
      },
    });
    await tx.milestoneSubmission.updateMany({
      where: { milestoneId: milestone.id, attempt: 1 },
      data: { status: "REJECTED", rejectionReasonRef: args.reason, decidedAt: blockTimestamp },
    });

    if (newDeadlineUnix > 0n) {
      const dlDedupe = `WORK_DEADLINE.${milestone.id}.${newDeadlineUnix.toString()}`;
      if (!(await tx.deadline.findUnique({ where: { dedupeKey: dlDedupe } }))) {
        const dl = await tx.deadline.create({
          data: {
            kind: "WORK_DEADLINE",
            source: "CHAIN",
            status: "PENDING",
            dedupeKey: dlDedupe,
            escrowId: escrow.id,
            milestoneId: milestone.id,
            chainValue: toDecimal(newDeadlineUnix),
            startsAt: blockTimestamp,
            dueAt,
            actAt,
            remindAt,
          },
        });
        const meta = { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" };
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
            availableAt: addSeconds(actAt, 2),
          },
          meta
        );
      }
    }
  } else {
    await tx.milestone.update({
      where: { id: milestone.id },
      data: {
        status: "DISPUTED",
        onChainStatus: "DISPUTED",
        rejections: rejCount,
        version: { increment: 1 },
      },
    });
    await tx.milestoneSubmission.updateMany({
      where: { milestoneId: milestone.id, attempt: 2 },
      data: { status: "DISPUTED", rejectionReasonRef: args.reason, decidedAt: blockTimestamp },
    });
  }

  await tx.chainIntent.updateMany({
    where: { milestoneId: milestone.id, action: "REJECT", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  await recordChainAudit(tx, {
    actorAddress: escrow.clientAddress,
    action: rejCount === 1 ? "milestone.revision_requested" : "milestone.rejected_disputed",
    entityType: "milestone",
    entityId: milestone.id,
    fromState: milestone.status,
    toState: rejCount === 1 ? "REVISION_REQUESTED" : "DISPUTED",
    reason: args.reason,
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleDisputeOpened(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex,
  siblings: ParsedEvent[]
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; tier: number };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const idx = Number(args.milestoneId);
  const milestone = escrow.milestones.find((m) => m.index === idx);
  if (!milestone) return escrow.id;

  const isAutoFail = siblings.some((s) => s.eventName === "AutoReleased");
  const tierNum = Number(args.tier);
  const isNeg = tierNum === 1;
  const negWindow = escrow.negotiationWindowSec ?? dep.negotiationWindowSec;
  const negEndsAt = isNeg ? addSeconds(blockTimestamp, negWindow) : null;
  const evWindowSec = Number(process.env.EVIDENCE_WINDOW_SECONDS ?? 60);
  const evDeadlineAt = negEndsAt
    ? new Date(Math.min(addSeconds(blockTimestamp, evWindowSec).getTime(), negEndsAt.getTime()))
    : addSeconds(blockTimestamp, evWindowSec);

  await tx.milestone.update({
    where: { id: milestone.id },
    data: { status: "DISPUTED", onChainStatus: "DISPUTED", version: { increment: 1 } },
  });

  const existingDispute = await tx.dispute.findUnique({ where: { milestoneId: milestone.id } });
  const dispute = existingDispute
    ? await tx.dispute.update({
        where: { id: existingDispute.id },
        data: {
          status: isNeg ? "NEGOTIATION" : "EVIDENCE_COLLECTION",
          onChainTier: isNeg ? "NEGOTIATION" : "ARBITRATION",
          origin:
            existingDispute.origin === "FREELANCER_REQUEST"
              ? "FREELANCER_REQUEST"
              : isAutoFail
              ? "AUTO_RELEASE_FAILED"
              : "CLIENT_SECOND_REJECTION",
          onChainOpenedAt: blockTimestamp,
          openedChainEventId: chainEventId,
          negotiationEndsAt: negEndsAt,
          evidenceDeadlineAt: evDeadlineAt,
          version: { increment: 1 },
        },
      })
    : await tx.dispute.create({
        data: {
          escrowId: escrow.id,
          milestoneId: milestone.id,
          milestoneIndex: idx,
          origin: isAutoFail ? "AUTO_RELEASE_FAILED" : "CLIENT_SECOND_REJECTION",
          status: isNeg ? "NEGOTIATION" : "EVIDENCE_COLLECTION",
          onChainTier: isNeg ? "NEGOTIATION" : "ARBITRATION",
          frozenAmount: milestone.amount,
          currency: milestone.currency,
          onChainOpenedAt: blockTimestamp,
          openedChainEventId: chainEventId,
          negotiationEndsAt: negEndsAt,
          evidenceDeadlineAt: evDeadlineAt,
        },
      });

  const meta = { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" };

  if (isNeg && negEndsAt) {
    const negUnix = Math.floor(negEndsAt.getTime() / 1000);
    const negDedupe = `NEGOTIATION_END.${dispute.id}.${negUnix}`;
    if (!(await tx.deadline.findUnique({ where: { dedupeKey: negDedupe } }))) {
      const dl = await tx.deadline.create({
        data: {
          kind: "NEGOTIATION_END",
          source: "CHAIN",
          status: "PENDING",
          dedupeKey: negDedupe,
          escrowId: escrow.id,
          milestoneId: milestone.id,
          disputeId: dispute.id,
          chainValue: toDecimal(BigInt(negUnix)),
          startsAt: blockTimestamp,
          dueAt: negEndsAt,
          actAt: addSeconds(negEndsAt, 1),
          remindAt: midpointDate(blockTimestamp, negEndsAt),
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
          availableAt: addSeconds(negEndsAt, 3),
        },
        meta
      );
    }
  } else {
    const evDedupe = `EVIDENCE_WINDOW.${dispute.id}.1`;
    if (!(await tx.deadline.findUnique({ where: { dedupeKey: evDedupe } }))) {
      const dl = await tx.deadline.create({
        data: {
          kind: "EVIDENCE_WINDOW",
          source: "POLICY",
          status: "PENDING",
          dedupeKey: evDedupe,
          escrowId: escrow.id,
          milestoneId: milestone.id,
          disputeId: dispute.id,
          startsAt: blockTimestamp,
          dueAt: evDeadlineAt,
          actAt: evDeadlineAt,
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
          availableAt: addSeconds(evDeadlineAt, 1),
        },
        meta
      );
    }
  }

  await recordChainAudit(tx, {
    action: "dispute.opened",
    entityType: "dispute",
    entityId: dispute.id,
    toState: dispute.status,
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleOfferProposed(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as {
    id: bigint;
    milestoneId: bigint;
    by: Address;
    freelancerAmount: bigint;
    clientAmount: bigint;
  };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;
  const dispute = await tx.dispute.findUnique({ where: { milestoneId: milestone.id } });
  if (!dispute) return escrow.id;

  await tx.disputeOffer.updateMany({
    where: { disputeId: dispute.id, status: "STANDING" },
    data: { status: "SUPERSEDED", supersededAt: blockTimestamp },
  });

  const byAddr = args.by.toLowerCase();
  const proposerRole = byAddr === escrow.clientAddress?.toLowerCase() ? "CLIENT" : "FREELANCER";
  const proposedById = await resolveActorUserId(tx, byAddr);

  await tx.disputeOffer.create({
    data: {
      disputeId: dispute.id,
      proposedById,
      proposerRole,
      proposerAddress: byAddr,
      freelancerAmount: toDecimal(args.freelancerAmount),
      clientAmount: toDecimal(args.clientAmount),
      status: "STANDING",
      chainEventId,
      txHash: txHash.toLowerCase(),
      proposedAt: blockTimestamp,
    },
  });

  await tx.chainIntent.updateMany({
    where: { disputeId: dispute.id, action: "PROPOSE_OFFER", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  await recordChainAudit(tx, {
    actorAddress: byAddr,
    action: "dispute.offer_proposed",
    entityType: "dispute",
    entityId: dispute.id,
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleAIReviewRecorded(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  _chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; reportHash: Hex; eligible: boolean };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;
  const dispute = await tx.dispute.findUnique({ where: { milestoneId: milestone.id } });
  if (!dispute) return escrow.id;

  await tx.dispute.update({
    where: { id: dispute.id },
    data: {
      status: "ARBITER_QUEUE",
      onChainTier: "ARBITRATION",
      aiReportHash: args.reportHash,
      aiEligible: args.eligible,
      aiRecordedAt: blockTimestamp,
      version: { increment: 1 },
    },
  });

  await tx.aIReview.updateMany({
    where: { milestoneId: milestone.id, reportHash: args.reportHash },
    data: { recordedOnChainAt: blockTimestamp },
  });

  await enqueue(
    tx,
    {
      aggregateType: "dispute",
      aggregateId: dispute.id,
      eventType: "dispute.escalated",
      queue: QUEUES.MAINTENANCE,
      jobName: JOB_NAMES.ARBITER_ASSIGN,
      dedupeKey: DedupeKeys.arbiterAssign(dispute.id, 1),
      payload: { disputeId: dispute.id, attempt: 1 },
    },
    { requestId: `chain_${txHash}`, actorType: "CHAIN", actorId: "indexer" }
  );

  await recordChainAudit(tx, {
    action: "dispute.ai_review_recorded",
    entityType: "dispute",
    entityId: dispute.id,
    fromState: dispute.status,
    toState: "ARBITER_QUEUE",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

type EscrowWithRelations = NonNullable<Awaited<ReturnType<typeof resolveEscrowByChainId>>>;
type MilestoneRow = EscrowWithRelations["milestones"][number];
type SettlementResolution = "MUTUAL_SETTLEMENT" | "HUMAN_ARBITRATION" | "OBJECTIVE_SILENCE" | "REFUND";

const RESOLUTION_BY_INDEX: readonly SettlementResolution[] = [
  "MUTUAL_SETTLEMENT",
  "HUMAN_ARBITRATION",
  "OBJECTIVE_SILENCE",
  "REFUND",
];
const OUTCOME_BY_RESOLUTION = {
  MUTUAL_SETTLEMENT: "MUTUAL_SETTLEMENT",
  HUMAN_ARBITRATION: "HUMAN_ARBITRATION",
  OBJECTIVE_SILENCE: "OBJECTIVE_SILENCE",
  REFUND: "FREELANCER_SILENCE_REFUND",
} as const;
const INSTRUCTION_TYPE_BY_RESOLUTION = {
  MUTUAL_SETTLEMENT: "MUTUAL_SETTLEMENT",
  HUMAN_ARBITRATION: "HUMAN_ARBITRATION",
  OBJECTIVE_SILENCE: "OBJECTIVE_SILENCE",
  REFUND: "MUTUAL_SETTLEMENT",
} as const;

/**
 * Pays out one milestone in the DB: milestone row, settlement instruction, CREDITED payments, deadlines.
 * Idempotent on milestone state: a cross-contract settlement emits resolver DisputeSettled and vault
 * MilestoneSettled in the same tx, and whichever is applied first wins; the other is a no-op.
 */
async function applyMilestoneSettlement(
  tx: Tx,
  dep: ContractDeployment,
  escrow: EscrowWithRelations,
  milestone: MilestoneRow,
  p: {
    resType: SettlementResolution;
    freelancerAmount: bigint;
    clientAmount: bigint;
    disputeId: string | null;
    chainEventId: string;
    blockTimestamp: Date;
    txHash: Hex;
    logIndex: number;
    action: string;
  }
): Promise<boolean> {
  const current = await tx.milestone.findUnique({ where: { id: milestone.id }, select: { status: true } });
  if (!current || current.status === "SETTLED" || current.status === "REFUNDED") return false;

  const msStatus = p.freelancerAmount > 0n ? "SETTLED" : "REFUNDED";
  await tx.milestone.update({
    where: { id: milestone.id },
    data: {
      status: msStatus,
      onChainStatus: p.freelancerAmount > 0n ? "RELEASED" : "REFUNDED",
      releasedAmount: toDecimal(p.freelancerAmount),
      refundedAmount: toDecimal(p.clientAmount),
      outcome: OUTCOME_BY_RESOLUTION[p.resType],
      settledAt: p.blockTimestamp,
      version: { increment: 1 },
    },
  });

  if (p.resType === "OBJECTIVE_SILENCE") {
    await tx.milestoneSubmission.updateMany({
      where: { milestoneId: milestone.id, status: "ON_CHAIN" },
      data: { status: "AUTO_RELEASED", decidedAt: p.blockTimestamp },
    });
  }

  const liveInstr = await tx.settlementInstruction.findFirst({
    where: { milestoneId: milestone.id, liveKey: milestone.id },
  });
  let instrId: string;
  if (liveInstr) {
    await tx.settlementInstruction.update({
      where: { id: liveInstr.id },
      data: {
        status: "CONFIRMED",
        liveKey: null,
        resultChainEventId: p.chainEventId,
        confirmedAt: p.blockTimestamp,
      },
    });
    instrId = liveInstr.id;
  } else {
    const createdInstr = await tx.settlementInstruction.create({
      data: {
        escrowId: escrow.id,
        milestoneId: milestone.id,
        disputeId: p.disputeId,
        type: INSTRUCTION_TYPE_BY_RESOLUTION[p.resType],
        source: "CHAIN_OBSERVED",
        status: "CONFIRMED",
        rail: escrow.rail,
        currency: escrow.currency,
        frozenAmount: milestone.amount,
        freelancerAmount: toDecimal(p.freelancerAmount),
        clientAmount: toDecimal(p.clientAmount),
        createdByType: "CHAIN",
        resultChainEventId: p.chainEventId,
        confirmedAt: p.blockTimestamp,
      },
    });
    instrId = createdInstr.id;
  }

  if (p.freelancerAmount > 0n && escrow.freelancerAddress) {
    const fl = escrow.participants.find((x) => x.role === "FREELANCER");
    await tx.payment.create({
      data: {
        deploymentId: dep.id,
        escrowId: escrow.id,
        milestoneId: milestone.id,
        settlementInstructionId: instrId,
        kind: "RELEASE",
        rail: escrow.rail,
        currency: escrow.currency,
        isTestnet: escrow.isTestnet,
        amount: toDecimal(p.freelancerAmount),
        status: "CREDITED",
        payeeAddress: escrow.freelancerAddress,
        payeeUserId: fl?.userId ?? null,
        sourceChainEventId: p.chainEventId,
        creditedAt: p.blockTimestamp,
      },
    });
  }
  if (p.clientAmount > 0n && escrow.clientAddress) {
    const cl = escrow.participants.find((x) => x.role === "CLIENT");
    await tx.payment.create({
      data: {
        deploymentId: dep.id,
        escrowId: escrow.id,
        milestoneId: milestone.id,
        settlementInstructionId: instrId,
        kind: "REFUND",
        rail: escrow.rail,
        currency: escrow.currency,
        isTestnet: escrow.isTestnet,
        amount: toDecimal(p.clientAmount),
        status: "CREDITED",
        payeeAddress: escrow.clientAddress,
        payeeUserId: cl?.userId ?? null,
        sourceChainEventId: p.chainEventId,
        creditedAt: p.blockTimestamp,
      },
    });
  }

  await tx.deadline.updateMany({
    where: { milestoneId: milestone.id, status: { in: ["PENDING", "REMINDED"] } },
    data: {
      status: "SATISFIED",
      closedAt: p.blockTimestamp,
      closeReason: p.resType === "OBJECTIVE_SILENCE" ? "auto_released" : "dispute_settled",
    },
  });

  await recordChainAudit(tx, {
    action: p.action,
    entityType: "milestone",
    entityId: milestone.id,
    fromState: current.status,
    toState: msStatus,
    txHash: p.txHash,
    logIndex: p.logIndex,
    escrowId: escrow.id,
  });
  return true;
}

/** Resolver DisputeSettled: dispute-level state, then the (idempotent) milestone payout. */
async function handleDisputeSettled(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as {
    id: bigint;
    milestoneId: bigint;
    resolution: number;
    freelancerAmount: bigint;
    clientAmount: bigint;
    rulingHash: Hex;
  };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;

  const resType = RESOLUTION_BY_INDEX[Number(args.resolution)] ?? "MUTUAL_SETTLEMENT";

  const dispute = await tx.dispute.findUnique({ where: { milestoneId: milestone.id } });
  if (dispute && dispute.status !== "SETTLED") {
    await tx.dispute.update({
      where: { id: dispute.id },
      data: {
        status: "SETTLED",
        onChainTier: "SETTLED",
        resolutionType: resType,
        freelancerAward: toDecimal(args.freelancerAmount),
        clientAward: toDecimal(args.clientAmount),
        rulingHash: args.rulingHash,
        settledAt: blockTimestamp,
        version: { increment: 1 },
      },
    });
  }
  if (dispute && resType === "MUTUAL_SETTLEMENT") {
    await tx.disputeOffer.updateMany({
      where: { disputeId: dispute.id, status: "STANDING" },
      data: { status: "ACCEPTED", acceptedAt: blockTimestamp },
    });
    await tx.chainIntent.updateMany({
      where: { disputeId: dispute.id, action: "ACCEPT_OFFER", status: { in: ["PREPARED", "SUBMITTED"] } },
      data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
    });
  }

  if (resType === "HUMAN_ARBITRATION") {
    await tx.arbitrationDecision.updateMany({
      where: { rulingHash: args.rulingHash, status: { in: ["SIGNED", "FINAL"] } },
      data: { status: "EXECUTED", executedAt: blockTimestamp },
    });
  }

  await applyMilestoneSettlement(tx, dep, escrow, milestone, {
    resType,
    freelancerAmount: args.freelancerAmount,
    clientAmount: args.clientAmount,
    disputeId: dispute?.id ?? null,
    chainEventId,
    blockTimestamp,
    txHash,
    logIndex: ev.logIndex!,
    action: "dispute.settled",
  });

  return escrow.id;
}

/**
 * Vault MilestoneSettled (resolver called settleDispute). Normally a no-op because the resolver's
 * DisputeSettled in the same tx (lower logIndex) already applied the payout; it only does the work if
 * that sibling is missing.
 */
async function handleMilestoneSettled(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex,
  siblings: ParsedEvent[]
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; freelancerAmount: bigint; clientAmount: bigint };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;

  const dispute = await tx.dispute.findUnique({ where: { milestoneId: milestone.id } });
  const sibling = siblings.find((s) => {
    if (s.eventName !== "DisputeSettled") return false;
    const a = s.args as { id: bigint; milestoneId: bigint };
    return a.id === args.id && a.milestoneId === args.milestoneId;
  });
  const resType: SettlementResolution = sibling
    ? RESOLUTION_BY_INDEX[Number((sibling.args as { resolution: number }).resolution)] ?? "MUTUAL_SETTLEMENT"
    : dispute?.onChainTier === "ARBITRATION"
    ? "HUMAN_ARBITRATION"
    : "MUTUAL_SETTLEMENT";

  const applied = await applyMilestoneSettlement(tx, dep, escrow, milestone, {
    resType,
    freelancerAmount: args.freelancerAmount,
    clientAmount: args.clientAmount,
    disputeId: dispute?.id ?? null,
    chainEventId,
    blockTimestamp,
    txHash,
    logIndex: ev.logIndex!,
    action: "milestone.settled",
  });

  if (applied && dispute && dispute.status !== "SETTLED") {
    await tx.dispute.update({
      where: { id: dispute.id },
      data: {
        status: "SETTLED",
        onChainTier: "SETTLED",
        resolutionType: resType,
        freelancerAward: toDecimal(args.freelancerAmount),
        clientAward: toDecimal(args.clientAmount),
        settledAt: blockTimestamp,
        version: { increment: 1 },
      },
    });
  }

  return escrow.id;
}

/**
 * Vault AutoReleased. aiPassed=true is the client-silence payout (the split vault no longer emits
 * DisputeSettled(ObjectiveSilence)). aiPassed=false is followed in the same tx by MilestoneFrozen and the
 * resolver's DisputeOpened(Arbitration), which handleDisputeOpened applies.
 */
async function handleAutoReleased(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex,
  siblings: ParsedEvent[]
) {
  const args = ev.args as { id: bigint; milestoneId: bigint; aiPassed: boolean };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;

  if (!args.aiPassed) {
    await recordChainAudit(tx, {
      action: "milestone.auto_release_failed",
      entityType: "milestone",
      entityId: milestone.id,
      fromState: milestone.status,
      toState: "DISPUTED",
      txHash,
      logIndex: ev.logIndex!,
      escrowId: escrow.id,
    });
    return escrow.id;
  }

  // Legacy single-contract deployments also emitted DisputeSettled(ObjectiveSilence); that handler pays out.
  if (siblings.some((s) => s.eventName === "DisputeSettled")) return escrow.id;

  const freelancer = escrow.freelancerAddress?.toLowerCase();
  const credited = siblings.find(
    (s) => s.eventName === "Credited" && (s.args as { account: Address }).account.toLowerCase() === freelancer
  );
  const amount = credited
    ? (credited.args as { amount: bigint }).amount
    : BigInt(toMoneyString(milestone.amount));

  await applyMilestoneSettlement(tx, dep, escrow, milestone, {
    resType: "OBJECTIVE_SILENCE",
    freelancerAmount: amount,
    clientAmount: 0n,
    disputeId: null,
    chainEventId,
    blockTimestamp,
    txHash,
    logIndex: ev.logIndex!,
    action: "milestone.auto_released",
  });

  await tx.dispute.updateMany({
    where: { milestoneId: milestone.id, origin: "FREELANCER_REQUEST", status: "OPENED" },
    data: { status: "CLOSED", closedAt: blockTimestamp, closeReason: "resolved_without_onchain_dispute" },
  });

  return escrow.id;
}

/** Vault MilestoneFrozen: the milestone is locked for a dispute (2nd rejection or failed autoRelease). */
async function handleMilestoneFrozen(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  _blockTimestamp: Date,
  _chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; milestoneId: bigint };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;
  const milestone = escrow.milestones.find((m) => m.index === Number(args.milestoneId));
  if (!milestone) return escrow.id;

  if (milestone.status !== "DISPUTED" || milestone.onChainStatus !== "DISPUTED") {
    await tx.milestone.update({
      where: { id: milestone.id },
      data: { status: "DISPUTED", onChainStatus: "DISPUTED", version: { increment: 1 } },
    });
  }

  await recordChainAudit(tx, {
    action: "milestone.frozen",
    entityType: "milestone",
    entityId: milestone.id,
    fromState: milestone.status,
    toState: "DISPUTED",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleRefunded(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { id: bigint; client: Address; amount: bigint; caller: Address };
  const escrow = await resolveEscrowByChainId(tx, dep, args.id);
  if (!escrow) return null;

  await tx.escrow.update({
    where: { id: escrow.id },
    data: {
      status: "REFUNDED",
      onChainStatus: "REFUNDED",
      refundedAt: blockTimestamp,
      version: { increment: 1 },
    },
  });

  const pendingMs = escrow.milestones.filter(
    (m) => m.status === "PENDING" || m.status === "IN_PROGRESS" || m.status === "REVISION_REQUESTED"
  );
  for (const m of pendingMs) {
    await tx.milestone.update({
      where: { id: m.id },
      data: {
        status: "REFUNDED",
        onChainStatus: "REFUNDED",
        refundedAmount: m.amount,
        outcome: "FREELANCER_SILENCE_REFUND",
        settledAt: blockTimestamp,
        version: { increment: 1 },
      },
    });
  }

  await tx.payment.updateMany({
    where: { escrowId: escrow.id, kind: "FUNDING" },
    data: { status: "REFUNDED", refundedAt: blockTimestamp },
  });

  const cl = escrow.participants.find((p) => p.role === "CLIENT");
  await tx.payment.create({
    data: {
      deploymentId: dep.id,
      escrowId: escrow.id,
      kind: "REFUND",
      rail: escrow.rail,
      currency: escrow.currency,
      isTestnet: escrow.isTestnet,
      amount: toDecimal(args.amount),
      status: "CREDITED",
      payeeAddress: args.client.toLowerCase(),
      payeeUserId: cl?.userId ?? null,
      sourceChainEventId: chainEventId,
      creditedAt: blockTimestamp,
    },
  });

  await tx.deadline.updateMany({
    where: { escrowId: escrow.id, status: { in: ["PENDING", "REMINDED"] } },
    data: { status: "SATISFIED", closedAt: blockTimestamp, closeReason: "escrow_refunded" },
  });

  await recordChainAudit(tx, {
    actorAddress: args.caller.toLowerCase(),
    action: "escrow.refunded",
    entityType: "escrow",
    entityId: escrow.id,
    fromState: escrow.status,
    toState: "REFUNDED",
    txHash,
    logIndex: ev.logIndex!,
    escrowId: escrow.id,
  });

  return escrow.id;
}

async function handleWithdrawn(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  blockTimestamp: Date,
  chainEventId: string,
  txHash: Hex
) {
  const args = ev.args as { account: Address; amount: bigint };
  const addr = args.account.toLowerCase();

  const openCredits = await tx.payment.findMany({
    where: {
      deploymentId: dep.id,
      payeeAddress: addr,
      status: "CREDITED",
    },
  });

  const sum = openCredits.reduce((acc, p) => acc + BigInt(toMoneyString(p.amount)), 0n);
  if (openCredits.length > 0) {
    await tx.payment.updateMany({
      where: { id: { in: openCredits.map((p) => p.id) } },
      data: {
        status: "SETTLED",
        withdrawChainEventId: chainEventId,
        settledAt: blockTimestamp,
      },
    });
  }

  if (sum !== args.amount) {
    logger.warn(
      { deploymentId: dep.id, addr, dbSum: sum.toString(), withdrawn: args.amount.toString() },
      "WITHDRAW_MISMATCH detected"
    );
  }

  await tx.chainIntent.updateMany({
    where: { walletAddress: addr, deploymentId: dep.id, action: "WITHDRAW", status: { in: ["PREPARED", "SUBMITTED"] } },
    data: { status: "CONFIRMED", resolvedChainEventId: chainEventId },
  });

  await recordChainAudit(tx, {
    actorAddress: addr,
    action: "payout.withdrawn",
    entityType: "payment",
    entityId: chainEventId,
    fromState: "CREDITED",
    toState: "SETTLED",
    txHash,
    logIndex: ev.logIndex!,
  });
}

async function handleRoleChange(
  tx: Tx,
  dep: ContractDeployment,
  ev: ParsedEvent,
  chainEventId: string,
  granted: boolean
) {
  const args = ev.args as { role: Hex; account: Address };
  const roleName = roleNameFromHash(args.role);
  if (!roleName) return;
  if (dep.disputeResolverAddress && ROLE_OWNER[roleName] !== ev.source) return;

  await tx.onchainRole.upsert({
    where: {
      deploymentId_roleHash_account: {
        deploymentId: dep.id,
        roleHash: args.role.toLowerCase(),
        account: args.account.toLowerCase(),
      },
    },
    create: {
      deploymentId: dep.id,
      roleName,
      roleHash: args.role.toLowerCase(),
      account: args.account.toLowerCase(),
      granted,
      lastChainEventId: chainEventId,
    },
    update: {
      granted,
      lastChainEventId: chainEventId,
    },
  });
}

export async function pollDeployment(deploymentId: string): Promise<{ processedBlocks: number; appliedEvents: number }> {
  const lockKey = `lock.indexer.${deploymentId}`;
  const redis = getRedis();
  let lockAcquired = true;
  try {
    const res = await redis.set(lockKey, "1", "EX", 30, "NX");
    lockAcquired = res === "OK";
  } catch {
    lockAcquired = true;
  }
  if (!lockAcquired) return { processedBlocks: 0, appliedEvents: 0 };

  try {
    const dep = await withSystem("indexer.load_dep", (tx) =>
      tx.contractDeployment.findUnique({ where: { id: deploymentId } })
    );
    if (!dep) return { processedBlocks: 0, appliedEvents: 0 };

    const cursor = await withSystem("indexer.load_cursor", (tx) =>
      tx.chainCursor.findUnique({ where: { deploymentId: dep.id } })
    );

    const client = getPublicClient();
    const head = await client.getBlockNumber();
    const confirmations = BigInt(process.env.CHAIN_CONFIRMATIONS ?? 0);
    const safeHead = head > confirmations ? head - confirmations : 0n;
    const maxRange = BigInt(process.env.INDEXER_MAX_BLOCK_RANGE ?? 500);

    const fromBlock = cursor ? cursor.lastProcessedBlock + 1n : dep.deployBlock;
    if (fromBlock > safeHead) {
      return { processedBlocks: 0, appliedEvents: 0 };
    }
    const toBlock = fromBlock + maxRange - 1n < safeHead ? fromBlock + maxRange - 1n : safeHead;

    // One getLogs over vault + resolver + registry; a settlement's DisputeSettled (resolver) and
    // MilestoneSettled/Credited (vault) then land in the same per-tx group below, ordered by logIndex.
    const rawLogs: Log[] = await client.getLogs({
      address: deploymentAddresses(dep),
      fromBlock,
      toBlock,
    });

    const parsedLogs = decodeDeploymentLogs(dep, rawLogs);

    const blocksMap = new Map<bigint, ParsedEvent[]>();
    for (const ev of parsedLogs) {
      const bn = ev.blockNumber ?? fromBlock;
      const list = blocksMap.get(bn) ?? [];
      list.push(ev);
      blocksMap.set(bn, list);
    }

    let appliedEvents = 0;
    const sortedBlocks = [...blocksMap.keys()].sort((a, b) => (a < b ? -1 : 1));

    for (const bn of sortedBlocks) {
      const block = await client.getBlock({ blockNumber: bn });
      const blockTs = fromChainUnix(block.timestamp);
      const eventsInBlock = (blocksMap.get(bn) ?? []).sort(
        (a, b) => Number(a.logIndex ?? 0) - Number(b.logIndex ?? 0)
      );

      const byTx = new Map<Hex, ParsedEvent[]>();
      for (const ev of eventsInBlock) {
        const th = ev.transactionHash as Hex;
        const arr = byTx.get(th) ?? [];
        arr.push(ev);
        byTx.set(th, arr);
      }

      for (const [txHash, siblings] of byTx) {
        await withSystem("indexer.apply_tx", async (tx) => {
          for (const ev of siblings) {
            const logIndex = Number(ev.logIndex ?? 0);
            const txIndex = Number(ev.transactionIndex ?? 0);
            const inserted = await tx.$queryRaw<{ id: string }[]>`
              INSERT INTO chain_event (
                id, deployment_id, chain_id, contract_address, block_number, block_hash,
                block_timestamp, tx_hash, tx_index, log_index, event_name, args, status
              ) VALUES (
                gen_random_uuid(), ${dep.id}::uuid, ${dep.chainId}, ${ev.address.toLowerCase()},
                ${bn}, ${block.hash ?? "0x" + "0".repeat(64)}, ${blockTs}, ${txHash.toLowerCase()},
                ${txIndex}, ${logIndex}, ${ev.eventName}, ${JSON.stringify(serializeArgs(ev.args as Record<string, unknown>))}::jsonb, 'PENDING'
              )
              ON CONFLICT (chain_id, tx_hash, log_index) DO NOTHING
              RETURNING id
            `;

            if (inserted.length === 0) continue;
            const chainEventId = inserted[0].id;
            let resolvedEscrowId: string | null = null;

            switch (ev.eventName) {
              case "EscrowCreated":
                resolvedEscrowId = await handleEscrowCreated(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "EscrowAccepted":
                resolvedEscrowId = await handleEscrowAccepted(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "MilestoneStarted":
                resolvedEscrowId = await handleMilestoneStarted(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "ProofSubmitted":
                resolvedEscrowId = await handleProofSubmitted(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "MilestoneApproved":
                resolvedEscrowId = await handleMilestoneApproved(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "MilestoneRejected":
                resolvedEscrowId = await handleMilestoneRejectedAndFollowUp(
                  tx,
                  dep,
                  ev,
                  blockTs,
                  chainEventId,
                  txHash,
                  siblings
                );
                break;
              case "DisputeOpened":
                resolvedEscrowId = await handleDisputeOpened(
                  tx,
                  dep,
                  ev,
                  blockTs,
                  chainEventId,
                  txHash,
                  siblings
                );
                break;
              case "OfferProposed":
                resolvedEscrowId = await handleOfferProposed(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "AIReviewRecorded":
                resolvedEscrowId = await handleAIReviewRecorded(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "DisputeSettled":
                resolvedEscrowId = await handleDisputeSettled(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "MilestoneSettled":
                resolvedEscrowId = await handleMilestoneSettled(
                  tx,
                  dep,
                  ev,
                  blockTs,
                  chainEventId,
                  txHash,
                  siblings
                );
                break;
              case "AutoReleased":
                resolvedEscrowId = await handleAutoReleased(tx, dep, ev, blockTs, chainEventId, txHash, siblings);
                break;
              case "MilestoneFrozen":
                resolvedEscrowId = await handleMilestoneFrozen(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "Refunded":
                resolvedEscrowId = await handleRefunded(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "EscrowCancelled": {
                const cArgs = ev.args as { id: bigint };
                const esc = await resolveEscrowByChainId(tx, dep, cArgs.id);
                if (esc) {
                  resolvedEscrowId = esc.id;
                  await tx.escrow.update({
                    where: { id: esc.id },
                    data: { status: "CANCELLED", onChainStatus: "CANCELLED", version: { increment: 1 } },
                  });
                  await tx.milestone.updateMany({
                    where: { escrowId: esc.id },
                    data: { status: "REFUNDED", outcome: "ESCROW_CANCELLED", settledAt: blockTs },
                  });
                }
                break;
              }
              case "EscrowCompleted": {
                const compArgs = ev.args as { id: bigint };
                const esc = await resolveEscrowByChainId(tx, dep, compArgs.id);
                if (esc) {
                  resolvedEscrowId = esc.id;
                  await tx.escrow.update({
                    where: { id: esc.id },
                    data: { status: "COMPLETED", onChainStatus: "COMPLETED", completedAt: blockTs, version: { increment: 1 } },
                  });
                  await tx.payment.updateMany({
                    where: { escrowId: esc.id, kind: "FUNDING" },
                    data: { status: "SETTLED", settledAt: blockTs },
                  });
                }
                break;
              }
              case "EvidenceAnchored": {
                const eaArgs = ev.args as { id: bigint; milestoneId: bigint; root: Hex };
                const esc = await resolveEscrowByChainId(tx, dep, eaArgs.id);
                if (esc) {
                  resolvedEscrowId = esc.id;
                  const ms = esc.milestones.find((m) => m.index === Number(eaArgs.milestoneId));
                  if (ms) {
                    await tx.milestone.update({
                      where: { id: ms.id },
                      data: { evidenceRoot: eaArgs.root },
                    });
                    await tx.evidenceSnapshot.updateMany({
                      where: { milestoneId: ms.id, merkleRoot: eaArgs.root },
                      data: { anchoredRoot: eaArgs.root, anchoredAt: blockTs },
                    });
                  }
                }
                break;
              }
              case "Withdrawn":
                await handleWithdrawn(tx, dep, ev, blockTs, chainEventId, txHash);
                break;
              case "RoleGranted":
                await handleRoleChange(tx, dep, ev, chainEventId, true);
                break;
              case "RoleRevoked":
                await handleRoleChange(tx, dep, ev, chainEventId, false);
                break;
              case "Paused":
              case "Unpaused":
                // pausedAt/unpausedAt gate vault timers (autoRelease pause grace). Resolver/registry pauses
                // are kept in chain_event; health reads their paused() live.
                if (ev.source === "vault") {
                  await tx.contractDeployment.update({
                    where: { id: dep.id },
                    data: ev.eventName === "Paused" ? { pausedAt: blockTs } : { unpausedAt: blockTs },
                  });
                } else {
                  logger.warn({ deploymentId: dep.id, source: ev.source, event: ev.eventName }, "indexer.contract_pause_changed");
                }
                break;
              case "Credited":
                // Payments are created by the settling handler (approve / autoRelease / settlement / refund).
                break;
              default:
                break;
            }

            await tx.chainTransaction.updateMany({
              where: { txHash: txHash.toLowerCase(), status: { in: ["SENT", "MINED"] } },
              data: { status: "CONFIRMED", confirmedAt: blockTs },
            });

            await tx.chainEvent.updateMany({
              where: { id: chainEventId, status: "PENDING" },
              data: {
                status: "APPLIED",
                escrowId: resolvedEscrowId,
                appliedAt: new Date(),
              },
            });

            appliedEvents++;
          }
        });
      }
    }

    const toBlockInfo = await client.getBlock({ blockNumber: toBlock });
    await withSystem("indexer.cursor", async (tx) => {
      await tx.chainCursor.upsert({
        where: { deploymentId: dep.id },
        create: {
          deploymentId: dep.id,
          lastProcessedBlock: toBlock,
          lastProcessedBlockHash: toBlockInfo.hash ?? null,
        },
        update: {
          lastProcessedBlock: toBlock,
          lastProcessedBlockHash: toBlockInfo.hash ?? null,
        },
      });
    });

    return { processedBlocks: Number(toBlock - fromBlock + 1n), appliedEvents };
  } finally {
    await redis.del(lockKey).catch(() => {});
  }
}

export async function pollAllDeployments() {
  const deployments = await withSystem("indexer.list", (tx) => listAllDeployments(tx));
  const results = [];
  for (const dep of deployments) {
    results.push(await pollDeployment(dep.id));
  }
  return results;
}

export { isDr1Deployment, decodeFunctionData };
