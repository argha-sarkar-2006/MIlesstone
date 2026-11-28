import type { Job } from "bullmq";
import type { Prisma } from "@prisma/client";
import { withSystem } from "../../src/shared/db/context";
import { enqueue } from "../../src/shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../src/shared/queue/names";
import {
  assertSafeWebhookUrl,
  decryptWebhookSecret,
  signWebhookPayload,
  WEBHOOK_BACKOFF_MS,
} from "../../src/modules/notification";

export async function processWebhooksJob(job: Job) {
  if (job.name === JOB_NAMES.WEBHOOK_FANOUT) {
    const { eventType, chainEventId, escrowId } = job.data as {
      eventType: string;
      chainEventId?: string;
      escrowId?: string;
    };
    const outboxId = String(job.data._outboxId ?? chainEventId ?? job.id);

    await withSystem("webhooks.fanout", async (tx) => {
      const escrow = escrowId
        ? await tx.escrow.findUnique({ where: { id: escrowId }, select: { createdById: true } })
        : null;
      const endpoints = await tx.webhookEndpoint.findMany({
        where: {
          status: "ACTIVE",
          ...(escrow ? { createdById: escrow.createdById } : {}),
        },
      });
      for (const ep of endpoints) {
        if (ep.eventTypes.length > 0 && !ep.eventTypes.includes(eventType)) continue;
        const payload = {
          id: outboxId,
          type: eventType,
          createdAt: new Date().toISOString(),
          data: { escrowId, chainEventId },
          livemode: false,
          network: Number(process.env.CHAIN_ID ?? 31337) === 11155111 ? "sepolia" : "hardhat",
        };
        const delivery = await tx.webhookDelivery.upsert({
          where: { endpointId_outboxEventId: { endpointId: ep.id, outboxEventId: outboxId } },
          create: {
            endpointId: ep.id,
            outboxEventId: outboxId,
            eventType,
            payload: payload as Prisma.InputJsonValue,
            status: "PENDING",
          },
          update: {},
        });
        await enqueue(
          tx,
          {
            aggregateType: "webhook_delivery",
            aggregateId: delivery.id,
            eventType: "webhook.deliver",
            queue: QUEUES.WEBHOOKS,
            jobName: JOB_NAMES.WEBHOOK_DELIVER,
            dedupeKey: DedupeKeys.webhookDeliver(delivery.id, 1),
            payload: { deliveryId: delivery.id, attempt: 1 },
          },
          { requestId: `wh_${delivery.id}`, actorType: "SYSTEM", actorId: "SYSTEM:webhook.fanout" }
        );
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.WEBHOOK_DELIVER) {
    const deliveryId = String(job.data.deliveryId);
    const attempt = Number(job.data.attempt ?? 1);
    const row = await withSystem("webhooks.load_delivery", (tx) =>
      tx.webhookDelivery.findUnique({ where: { id: deliveryId }, include: { endpoint: true } })
    );
    if (!row || row.status === "SUCCEEDED" || row.status === "DEAD") return;

    try {
      await assertSafeWebhookUrl(row.endpoint.url);
      const secret = decryptWebhookSecret(row.endpoint.secretCiphertext);
      const rawBody = JSON.stringify(row.payload);
      const ts = Math.floor(Date.now() / 1000);
      const sig = signWebhookPayload(secret, ts, rawBody);

      const res = await fetch(row.endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "MilestoneLock-Event-Id": row.outboxEventId,
          "MilestoneLock-Event-Type": row.eventType,
          "MilestoneLock-Signature": sig,
        },
        body: rawBody,
        signal: AbortSignal.timeout(10_000),
      });
      const snippet = (await res.text().catch(() => "")).slice(0, 1024);

      if (res.ok) {
        await withSystem("webhooks.mark_ok", (tx) =>
          tx.webhookDelivery.update({
            where: { id: row.id },
            data: {
              status: "SUCCEEDED",
              attempt,
              responseStatus: res.status,
              responseSnippet: snippet,
              lastAttemptAt: new Date(),
              deliveredAt: new Date(),
            },
          })
        );
        return;
      }
      throw new Error(`HTTP ${res.status}: ${snippet}`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const delayMs = WEBHOOK_BACKOFF_MS[attempt - 1];
      await withSystem("webhooks.mark_fail", async (tx) => {
        if (!delayMs) {
          await tx.webhookDelivery.update({
            where: { id: row.id },
            data: { status: "DEAD", attempt, lastAttemptAt: new Date(), error: errMsg },
          });
        } else {
          const nextAttemptAt = new Date(Date.now() + delayMs);
          await tx.webhookDelivery.update({
            where: { id: row.id },
            data: { status: "FAILED", attempt, nextAttemptAt, lastAttemptAt: new Date(), error: errMsg },
          });
          await enqueue(
            tx,
            {
              aggregateType: "webhook_delivery",
              aggregateId: row.id,
              eventType: "webhook.deliver",
              queue: QUEUES.WEBHOOKS,
              jobName: JOB_NAMES.WEBHOOK_DELIVER,
              dedupeKey: DedupeKeys.webhookDeliver(row.id, attempt + 1),
              payload: { deliveryId: row.id, attempt: attempt + 1 },
              availableAt: nextAttemptAt,
            },
            { requestId: `wh_${row.id}`, actorType: "SYSTEM", actorId: "SYSTEM:webhook.deliver" }
          );
        }
      });
    }
  }
}
