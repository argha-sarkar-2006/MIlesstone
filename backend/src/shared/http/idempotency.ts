import { Prisma } from "@prisma/client";
import { basePrisma } from "../db/prisma";
import { Tx } from "../db/context";
import { canonicalJson, sha256Hex } from "../canonical";
import { ApiError } from "./errors";

export type IdempotencyAcquisition =
  | { kind: "EXECUTE"; recordId: string; requestHash: string }
  | { kind: "REPLAY"; status: number; body: unknown };

export async function acquireIdempotency(args: {
  scope: string;
  key: string;
  method: string;
  path: string;
  requestPayload: unknown;
  requestId: string;
  ttlHours?: number;
}): Promise<IdempotencyAcquisition> {
  if (!args.key || args.key.length > 128) {
    throw new ApiError("IDEMPOTENCY_KEY_REQUIRED", "Valid Idempotency-Key header is required (<= 128 chars)");
  }

  const requestHash = sha256Hex(canonicalJson(args.requestPayload));
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + 30_000);
  const expiresAt = new Date(now.getTime() + (args.ttlHours ?? 24) * 3600_000);

  const inserted = await basePrisma.$queryRaw<{ id: string }[]>`
    INSERT INTO idempotency_record (id, scope, key, method, path, request_hash, status, request_id, locked_until, expires_at)
    VALUES (gen_random_uuid(), ${args.scope}, ${args.key}, ${args.method}, ${args.path}, ${requestHash}, 'IN_PROGRESS', ${args.requestId}, ${lockedUntil}, ${expiresAt})
    ON CONFLICT (scope, key) DO NOTHING
    RETURNING id
  `;

  if (inserted.length > 0) {
    return { kind: "EXECUTE", recordId: inserted[0].id, requestHash };
  }

  const existing = await basePrisma.idempotencyRecord.findUnique({
    where: { scope_key: { scope: args.scope, key: args.key } },
  });

  if (!existing) {
    throw new ApiError("IDEMPOTENCY_IN_PROGRESS", "Concurrent request in progress");
  }

  if (existing.requestHash !== requestHash) {
    throw new ApiError(
      "IDEMPOTENCY_KEY_REUSED",
      "Idempotency-Key was already used with a different request payload"
    );
  }

  if (existing.status === "COMPLETED") {
    return {
      kind: "REPLAY",
      status: existing.responseStatus ?? 200,
      body: existing.responseBody,
    };
  }

  if (existing.lockedUntil > now) {
    throw new ApiError("IDEMPOTENCY_IN_PROGRESS", "Request with this Idempotency-Key is currently in progress");
  }

  const takenOver = await basePrisma.$queryRaw<{ id: string }[]>`
    UPDATE idempotency_record
       SET locked_until = ${lockedUntil}, request_id = ${args.requestId}
     WHERE id = ${existing.id}::uuid AND status = 'IN_PROGRESS' AND locked_until <= ${now}
    RETURNING id
  `;

  if (takenOver.length === 0) {
    throw new ApiError("IDEMPOTENCY_IN_PROGRESS", "Concurrent request in progress");
  }

  return { kind: "EXECUTE", recordId: takenOver[0].id, requestHash };
}

export async function completeIdempotency(
  tx: Tx,
  recordId: string,
  status: number,
  body: unknown
): Promise<void> {
  await tx.idempotencyRecord.update({
    where: { id: recordId },
    data: {
      status: "COMPLETED",
      responseStatus: status,
      responseBody: body as Prisma.InputJsonValue,
    },
  });
}

export async function releaseIdempotencyOnError(recordId: string): Promise<void> {
  await basePrisma.idempotencyRecord.deleteMany({
    where: { id: recordId, status: "IN_PROGRESS" },
  });
}
