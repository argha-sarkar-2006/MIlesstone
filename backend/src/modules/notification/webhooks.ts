import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import * as net from "node:net";
import type { Prisma } from "@prisma/client";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";

function getEncKey(): Buffer {
  const b64 = process.env.WEBHOOK_SECRET_ENC_KEY ?? "";
  const buf = Buffer.from(b64, "base64");
  if (buf.length !== 32) {
    throw new Error("WEBHOOK_SECRET_ENC_KEY must decode to 32 bytes");
  }
  return buf;
}

export function encryptWebhookSecret(plain: string): string {
  const key = getEncKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptWebhookSecret(ciphertextB64: string): string {
  const key = getEncKey();
  const raw = Buffer.from(ciphertextB64, "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function isPrivateOrBlockedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;
  if (ip === "::1" || ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new ApiError("VALIDATION_FAILED", "Invalid webhook URL");
  }
  if (u.protocol !== "https:") {
    throw new ApiError("VALIDATION_FAILED", "Webhook URL must use https://");
  }
  if (net.isIP(u.hostname) && isPrivateOrBlockedIp(u.hostname)) {
    throw new ApiError("FORBIDDEN", "Private or loopback webhook IP is blocked");
  }
  const resolved = await lookup(u.hostname, { all: true }).catch(() => []);
  if (resolved.length === 0 || resolved.some((r) => isPrivateOrBlockedIp(r.address))) {
    throw new ApiError("FORBIDDEN", "Webhook host resolves to a blocked private/loopback IP");
  }
  return u;
}

export function signWebhookPayload(secret: string, timestampSec: number, rawBody: string): string {
  const mac = createHmac("sha256", secret).update(`${timestampSec}.${rawBody}`).digest("hex");
  return `t=${timestampSec},v1=${mac}`;
}

export const WEBHOOK_BACKOFF_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
  24 * 60 * 60_000,
];

export async function createWebhookEndpoint(
  ctx: Ctx,
  tx: Tx,
  input: { url: string; events: string[]; description?: string }
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  await assertSafeWebhookUrl(input.url);
  const rawSecret = `whsec_${randomBytes(24).toString("base64url")}`;
  const endpoint = await tx.webhookEndpoint.create({
    data: {
      url: input.url,
      description: input.description ?? null,
      secretCiphertext: encryptWebhookSecret(rawSecret),
      eventTypes: input.events,
      createdById: ctx.actor.userId,
    },
  });
  return {
    endpoint: {
      id: endpoint.id,
      url: endpoint.url,
      eventTypes: endpoint.eventTypes,
      status: endpoint.status,
    },
    secret: rawSecret,
  };
}

export async function listWebhookEndpoints(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  return tx.webhookEndpoint.findMany({
    where: { createdById: ctx.actor.userId },
    select: {
      id: true,
      url: true,
      description: true,
      eventTypes: true,
      status: true,
      failureCount: true,
      createdAt: true,
    },
  });
}

export async function testWebhookEndpoint(ctx: Ctx, tx: Tx, endpointId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const ep = await tx.webhookEndpoint.findFirst({
    where: { id: endpointId, createdById: ctx.actor.userId },
  });
  if (!ep) throw new ApiError("NOT_FOUND", "Webhook endpoint not found");
  const fakeEventId = randomBytes(16).toString("hex");
  const delivery = await tx.webhookDelivery.create({
    data: {
      endpointId: ep.id,
      outboxEventId: "00000000-0000-0000-0000-000000000000",
      eventType: "webhook.test",
      payload: {
        id: fakeEventId,
        type: "webhook.test",
        createdAt: new Date().toISOString(),
        data: { endpointId: ep.id },
        livemode: false,
        network: "sepolia",
      } as Prisma.InputJsonValue,
      status: "PENDING",
    },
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
    { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: ctx.actor.userId }
  );
  return { deliveryId: delivery.id };
}
