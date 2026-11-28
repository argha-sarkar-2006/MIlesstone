import { Queue } from "bullmq";
import IORedis from "ioredis";
import { withSystem } from "../src/shared/db/context";
import { logger } from "../src/shared/logger";
import {
  CORE_QUEUES,
  QUEUE_JOB_DEFAULTS,
  QUEUES,
  type QueueName,
} from "../src/shared/queue/names";

let connection: IORedis | null = null;
const queueMap = new Map<QueueName, Queue>();

export function getBullConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

export function getQueue(name: QueueName): Queue {
  let q = queueMap.get(name);
  if (!q) {
    q = new Queue(name, { connection: getBullConnection() });
    queueMap.set(name, q);
  }
  return q;
}

export function getAllCoreQueues(): Queue[] {
  return CORE_QUEUES.map((name) => getQueue(name));
}

type OutboxRow = {
  id: string;
  queue: string;
  job_name: string;
  payload: Record<string, unknown>;
  meta: Record<string, unknown> | null;
  request_id: string | null;
  dedupe_key: string;
};

export async function dispatchOutboxBatch(): Promise<number> {
  return withSystem(
    "outbox.dispatch",
    async (tx) => {
      const batch = await tx.$queryRaw<OutboxRow[]>`
        SELECT id, queue, job_name, payload, meta, request_id, dedupe_key
          FROM outbox_event
         WHERE published_at IS NULL AND available_at <= now()
         ORDER BY created_at ASC
         LIMIT 100
         FOR UPDATE SKIP LOCKED
      `;
      if (batch.length === 0) return 0;

      const publishedIds: string[] = [];
      for (const r of batch) {
        const qName = r.queue as QueueName;
        if (!Object.values(QUEUES).includes(qName)) {
          logger.error({ outboxId: r.id, queue: r.queue }, "Unknown outbox queue");
          continue;
        }
        try {
          await getQueue(qName).add(
            r.job_name,
            {
              ...r.payload,
              _meta: r.meta,
              _outboxId: r.id,
              _requestId: r.request_id,
            },
            {
              jobId: r.dedupe_key,
              ...QUEUE_JOB_DEFAULTS[qName],
            }
          );
          publishedIds.push(r.id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await tx.$executeRaw`
            UPDATE outbox_event SET attempts = attempts + 1, last_error = ${msg} WHERE id = ${r.id}::uuid
          `;
        }
      }

      if (publishedIds.length > 0) {
        await tx.$executeRaw`
          UPDATE outbox_event
             SET published_at = now(), attempts = attempts + 1, last_error = NULL
           WHERE id = ANY(${publishedIds}::uuid[])
        `;
      }
      return publishedIds.length;
    },
    { timeout: 15_000 }
  );
}
