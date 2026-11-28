import type { Prisma } from "@prisma/client";
import type { Ctx, Tx } from "../../shared/db/context";
import { encodeCursor } from "../../shared/http/pagination";
import { insertAuditLog, listAuditLogs, type AuditEntryInput } from "./repo";

export async function record(
  tx: Tx,
  entry: Omit<AuditEntryInput, "actorType" | "actorId" | "requestId"> & {
    actorType?: AuditEntryInput["actorType"];
    actorId?: string | null;
    requestId?: string | null;
  },
  ctx?: Pick<Ctx, "actor" | "requestId">
) {
  let actorType: AuditEntryInput["actorType"] = entry.actorType ?? "SYSTEM";
  let actorId: string | null = entry.actorId ?? null;

  if (!entry.actorType && ctx) {
    if (ctx.actor.type === "USER") {
      actorType = "USER";
      actorId = ctx.actor.userId;
    } else if (ctx.actor.type === "API_KEY") {
      actorType = "API_KEY";
      actorId = ctx.actor.apiKeyId;
    } else {
      actorType = "SYSTEM";
      actorId = ctx.actor.actorId;
    }
  }

  return insertAuditLog(tx, {
    ...entry,
    actorType,
    actorId,
    requestId: entry.requestId ?? ctx?.requestId ?? null,
  });
}

export async function list(
  tx: Tx,
  filters: {
    entityType?: string;
    entityId?: string;
    limit: number;
    cursor?: { c: string; i: string } | null;
  }
) {
  const rows = await listAuditLogs(tx, filters);
  const hasMore = rows.length > filters.limit;
  const items = hasMore ? rows.slice(0, filters.limit) : rows;
  const nextCursor = hasMore ? encodeCursor(items[items.length - 1]) : null;
  return { items, nextCursor };
}

export type AuditMeta = Prisma.InputJsonObject;
