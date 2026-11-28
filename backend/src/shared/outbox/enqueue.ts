import type { Prisma } from "@prisma/client";
import type { Tx } from "../db/context";
import type { QueueName } from "../queue/names";

export type RequestMeta = {
  requestId: string;
  actorType: string;
  actorId?: string | null;
  traceId?: string | null;
};

export async function enqueue(
  tx: Tx,
  e: {
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    queue: QueueName;
    jobName: string;
    dedupeKey: string;
    payload: Prisma.InputJsonObject;
    availableAt?: Date;
  },
  meta: RequestMeta
): Promise<void> {
  await tx.outboxEvent.upsert({
    where: { dedupeKey: e.dedupeKey },
    create: {
      aggregateType: e.aggregateType,
      aggregateId: e.aggregateId,
      eventType: e.eventType,
      queue: e.queue,
      jobName: e.jobName,
      payload: e.payload,
      meta: meta as unknown as Prisma.InputJsonObject,
      requestId: meta.requestId,
      dedupeKey: e.dedupeKey,
      availableAt: e.availableAt ?? new Date(),
    },
    update: {},
  });
}
