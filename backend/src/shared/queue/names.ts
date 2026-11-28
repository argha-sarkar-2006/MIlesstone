import type { JobsOptions } from "bullmq";

export const QUEUES = {
  CHAIN_INDEXER: "chain-indexer",
  CHAIN_RELAY_AUTOMATION: "chain-relay-automation",
  CHAIN_RELAY_EVIDENCE: "chain-relay-evidence",
  DEADLINES: "deadlines",
  EVIDENCE: "evidence",
  AI_REVIEW: "ai-review",
  NOTIFICATIONS: "notifications",
  WEBHOOKS: "webhooks",
  MAINTENANCE: "maintenance",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const CORE_QUEUES: QueueName[] = [
  QUEUES.CHAIN_INDEXER,
  QUEUES.CHAIN_RELAY_AUTOMATION,
  QUEUES.CHAIN_RELAY_EVIDENCE,
  QUEUES.DEADLINES,
  QUEUES.EVIDENCE,
  QUEUES.NOTIFICATIONS,
  QUEUES.WEBHOOKS,
  QUEUES.MAINTENANCE,
];

export const AI_QUEUES: QueueName[] = [QUEUES.AI_REVIEW];

export const JOB_NAMES = {
  INDEXER_POLL: "indexer.poll",
  INDEXER_BACKFILL: "indexer.backfill",
  TX_AUTO_RELEASE: "tx.autoRelease",
  TX_CLAIM_REFUND: "tx.claimRefund",
  TX_RECORD_AI_REVIEW: "tx.recordAIReview",
  TX_RESOLVE_DISPUTE: "tx.resolveDispute",
  TX_ANCHOR_EVIDENCE: "tx.anchorEvidence",
  TX_MONITOR: "tx.monitor",
  DEADLINE_SWEEP: "deadline.sweep",
  DEADLINE_REMIND: "deadline.remind",
  DEADLINE_FIRE: "deadline.fire",
  EVIDENCE_SCAN: "evidence.scan",
  EVIDENCE_HASH: "evidence.hash",
  EVIDENCE_EXTRACT: "evidence.extract",
  EVIDENCE_SNAPSHOT: "evidence.snapshot",
  EVIDENCE_PIN: "evidence.pin",
  AI_SILENCE_CHECK: "ai.silenceCheck",
  AI_DISPUTE_REVIEW: "ai.disputeReview",
  NOTIFY_DISPATCH: "notify.dispatch",
  WEBHOOK_FANOUT: "webhook.fanout",
  WEBHOOK_DELIVER: "webhook.deliver",
  ARBITER_ASSIGN: "arbiter.assign",
  SIGNER_ROUTE: "signer.route",
  RECONCILE_CHAIN: "reconcile.chain",
  RECONCILE_CREDITS: "reconcile.credits",
  OPS_ROLE_AUDIT: "ops.roleAudit",
  OPS_RELAYER_BALANCE: "ops.relayerBalance",
  OPS_OUTBOX_STUCK: "ops.outboxStuck",
  CLEANUP_OUTBOX: "cleanup.outbox",
  CLEANUP_IDEMPOTENCY: "cleanup.idempotency",
  CLEANUP_EVIDENCE_ORPHANS: "cleanup.evidenceOrphans",
} as const;

export const QUEUE_JOB_DEFAULTS: Record<QueueName, JobsOptions> = {
  [QUEUES.CHAIN_INDEXER]: {
    attempts: 5,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.CHAIN_RELAY_AUTOMATION]: {
    attempts: 8,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.CHAIN_RELAY_EVIDENCE]: {
    attempts: 8,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.DEADLINES]: {
    attempts: 5,
    backoff: { type: "exponential", delay: 10000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.EVIDENCE]: {
    attempts: 5,
    backoff: { type: "exponential", delay: 30000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.AI_REVIEW]: {
    attempts: 3,
    backoff: { type: "exponential", delay: 30000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.NOTIFICATIONS]: {
    attempts: 5,
    backoff: { type: "exponential", delay: 10000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.WEBHOOKS]: {
    attempts: 7,
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
  [QUEUES.MAINTENANCE]: {
    attempts: 5,
    backoff: { type: "exponential", delay: 10000 },
    removeOnComplete: { age: 604800 },
    removeOnFail: { age: 2592000 },
  },
};

export const DedupeKeys = {
  claimRefund: (escrowId: string, i: number, deadlineUnix: string | number | bigint) =>
    `tx.claimRefund.${escrowId}.${i}.${deadlineUnix}`,
  autoRelease: (escrowId: string, i: number, reviewDeadlineUnix: string | number | bigint) =>
    `tx.autoRelease.${escrowId}.${i}.${reviewDeadlineUnix}`,
  recordAIReview: (escrowId: string, i: number) => `tx.recordAIReview.${escrowId}.${i}`,
  anchorEvidence: (escrowId: string, i: number, root: string) =>
    `tx.anchorEvidence.${escrowId}.${i}.${root}`,
  resolveDispute: (instructionId: string) => `tx.resolveDispute.${instructionId}`,
  txMonitor: (chainTxId: string, n: number) => `tx.monitor.${chainTxId}.${n}`,
  deadlineRemind: (deadlineId: string) => `deadline.remind.${deadlineId}`,
  deadlineFire: (deadlineId: string, attempt: number) => `deadline.fire.${deadlineId}.${attempt}`,
  evidenceScan: (versionId: string) => `evidence.scan.${versionId}`,
  evidenceHash: (versionId: string) => `evidence.hash.${versionId}`,
  evidenceExtract: (versionId: string) => `evidence.extract.${versionId}`,
  evidenceSnapshot: (milestoneId: string, purpose: string, version: number) =>
    `evidence.snapshot.${milestoneId}.${purpose}.${version}`,
  evidencePin: (submissionId: string) => `evidence.pin.${submissionId}`,
  aiSilenceCheck: (aiReviewId: string) => `ai.silenceCheck.${aiReviewId}`,
  aiDisputeReview: (aiReviewId: string) => `ai.disputeReview.${aiReviewId}`,
  notify: (template: string, userId: string, entityId: string, stage: string) =>
    `notify.${template}.${userId}.${entityId}.${stage}`,
  webhookFanout: (outboxEventId: string) => `webhook.fanout.${outboxEventId}`,
  webhookDeliver: (deliveryId: string, attempt: number) => `webhook.deliver.${deliveryId}.${attempt}`,
  arbiterAssign: (disputeId: string, attempt: number) => `arbiter.assign.${disputeId}.${attempt}`,
  signerRoute: (instructionId: string, tier: string) => `signer.route.${instructionId}.${tier}`,
};
