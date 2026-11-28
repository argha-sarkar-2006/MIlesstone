import { JOB_NAMES, QUEUES } from "../src/shared/queue/names";
import { getQueue } from "./dispatcher";

export async function registerRepeatableSchedulers(): Promise<void> {
  const isDemo = process.env.DEMO_MODE === "true" || process.env.APP_ENV === "local";
  const indexerMs = Number(process.env.INDEXER_POLL_MS ?? (isDemo ? 4000 : 12000));

  await getQueue(QUEUES.CHAIN_INDEXER).upsertJobScheduler(
    "indexer-poll",
    { every: indexerMs },
    { name: JOB_NAMES.INDEXER_POLL, data: {} }
  );

  await getQueue(QUEUES.DEADLINES).upsertJobScheduler(
    "deadline-sweep",
    { every: 15_000 },
    { name: JOB_NAMES.DEADLINE_SWEEP, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "reconcile-chain",
    { every: isDemo ? 60_000 : 300_000 },
    { name: JOB_NAMES.RECONCILE_CHAIN, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "reconcile-credits",
    { every: isDemo ? 120_000 : 900_000 },
    { name: JOB_NAMES.RECONCILE_CREDITS, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "role-audit",
    { every: 600_000 },
    { name: JOB_NAMES.OPS_ROLE_AUDIT, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "relayer-balance",
    { every: isDemo ? 120_000 : 600_000 },
    { name: JOB_NAMES.OPS_RELAYER_BALANCE, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "outbox-stuck",
    { every: 60_000 },
    { name: JOB_NAMES.OPS_OUTBOX_STUCK, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "cleanup-outbox",
    { every: 86_400_000 },
    { name: JOB_NAMES.CLEANUP_OUTBOX, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "cleanup-idempotency",
    { every: 3_600_000 },
    { name: JOB_NAMES.CLEANUP_IDEMPOTENCY, data: {} }
  );

  await getQueue(QUEUES.MAINTENANCE).upsertJobScheduler(
    "cleanup-evidence-orphans",
    { every: 3_600_000 },
    { name: JOB_NAMES.CLEANUP_EVIDENCE_ORPHANS, data: {} }
  );
}
