import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { encodeCursor } from "../../shared/http/pagination";

export async function listMyNotifications(
  ctx: Ctx,
  tx: Tx,
  filters: { limit: number; cursor?: { c: string; i: string } | null }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const rows = await tx.notification.findMany({
    where: {
      userId: ctx.actor.userId,
      channel: "IN_APP",
      ...(filters.cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(filters.cursor.c) } },
              { createdAt: new Date(filters.cursor.c), id: { lt: filters.cursor.i } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filters.limit + 1,
  });
  const hasMore = rows.length > filters.limit;
  const items = hasMore ? rows.slice(0, filters.limit) : rows;
  const nextCursor = hasMore ? encodeCursor(items[items.length - 1]) : null;
  return { items, nextCursor };
}

export async function markNotificationRead(ctx: Ctx, tx: Tx, notificationId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const n = await tx.notification.findUnique({ where: { id: notificationId } });
  if (!n || n.userId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Notification not found");
  }
  return tx.notification.update({
    where: { id: n.id },
    data: { readAt: n.readAt ?? new Date() },
  });
}
