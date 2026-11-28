import type { Prisma } from "@prisma/client";
import type { Tx } from "../../shared/db/context";

export type AuditEntryInput = {
  actorType: "USER" | "API_KEY" | "SYSTEM" | "CHAIN";
  actorId?: string | null;
  actorAddress?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  fromState?: string | null;
  toState?: string | null;
  reason?: string | null;
  requestId?: string | null;
  chainTxHash?: string | null;
  chainLogIndex?: number | null;
  metadata?: Prisma.InputJsonObject;
};

export async function insertAuditLog(tx: Tx, entry: AuditEntryInput) {
  return tx.auditLog.create({
    data: {
      actorType: entry.actorType,
      actorId: entry.actorId ?? null,
      actorAddress: entry.actorAddress?.toLowerCase() ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      fromState: entry.fromState ?? null,
      toState: entry.toState ?? null,
      reason: entry.reason ?? null,
      requestId: entry.requestId ?? null,
      chainTxHash: entry.chainTxHash ?? null,
      chainLogIndex: entry.chainLogIndex ?? null,
      metadata: entry.metadata,
    },
  });
}

export async function listAuditLogs(
  tx: Tx,
  filters: {
    entityType?: string;
    entityId?: string;
    limit: number;
    cursor?: { c: string; i: string } | null;
  }
) {
  return tx.auditLog.findMany({
    where: {
      ...(filters.entityType ? { entityType: filters.entityType } : {}),
      ...(filters.entityId ? { entityId: filters.entityId } : {}),
      ...(filters.cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(filters.cursor.c) } },
              {
                createdAt: new Date(filters.cursor.c),
                id: { lt: filters.cursor.i },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filters.limit + 1,
  });
}
