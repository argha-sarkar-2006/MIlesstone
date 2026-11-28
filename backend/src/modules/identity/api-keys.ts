import { createHmac } from "node:crypto";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { newApiKeySecret } from "../../shared/ids";
import { record as auditRecord } from "../audit";

export const ALLOWED_API_KEY_SCOPES = new Set([
  "escrows:read",
  "escrows:write",
  "disputes:read",
  "webhooks:manage",
  "audit:read",
]);

export async function createApiKey(
  ctx: Ctx,
  tx: Tx,
  input: { name: string; scopes: string[]; expiresAt?: string }
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Only session users can create API keys");
  }
  for (const s of input.scopes) {
    if (!ALLOWED_API_KEY_SCOPES.has(s)) {
      throw new ApiError("VALIDATION_FAILED", `Invalid API key scope: ${s}`);
    }
  }

  const { secret, prefix, raw } = newApiKeySecret();
  const pepper = process.env.API_KEY_PEPPER ?? "";
  const secretHash = createHmac("sha256", pepper).update(secret).digest("hex");

  const row = await tx.apiKey.create({
    data: {
      name: input.name,
      prefix,
      secretHash,
      scopes: input.scopes,
      createdById: ctx.actor.userId,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    },
  });

  await auditRecord(
    tx,
    {
      action: "api_key.created",
      entityType: "api_key",
      entityId: row.id,
      toState: "ACTIVE",
    },
    ctx
  );

  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    secret: raw,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listApiKeys(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  return tx.apiKey.findMany({
    where: { createdById: ctx.actor.userId },
    select: {
      id: true,
      name: true,
      prefix: true,
      scopes: true,
      lastUsedAt: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function revokeApiKey(ctx: Ctx, tx: Tx, keyId: string) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const key = await tx.apiKey.findFirst({ where: { id: keyId, createdById: ctx.actor.userId } });
  if (!key) throw new ApiError("NOT_FOUND", "API key not found");
  const updated = await tx.apiKey.update({
    where: { id: key.id },
    data: { revokedAt: new Date() },
  });
  await auditRecord(
    tx,
    {
      action: "api_key.revoked",
      entityType: "api_key",
      entityId: key.id,
      toState: "REVOKED",
    },
    ctx
  );
  return { id: updated.id, revokedAt: updated.revokedAt?.toISOString() ?? null };
}
