import type { AccountRole, PlatformRole } from "@prisma/client";
import { basePrisma } from "./prisma";
import { tenantExtension } from "./extension";
import { newRequestId } from "../ids";
import { logger } from "../logger";

export const db = basePrisma.$extends(tenantExtension);

export type Tx = Omit<
  typeof basePrisma,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

export type Actor =
  | { type: "USER"; userId: string }
  | { type: "API_KEY"; apiKeyId: string; userId: string }
  | { type: "SYSTEM"; actorId: string };

export type CtxScope = "user" | "api_key" | "arbiter" | "signer" | "platform_admin" | "system";

export type Ctx = {
  requestId: string;
  actor: Actor;
  accountRole: AccountRole;
  participantRole: "CLIENT" | "FREELANCER" | null;
  platformRoles: PlatformRole[];
  scope: CtxScope;
};

export function systemCtx(reason: string, requestId?: string): Ctx {
  return {
    requestId: requestId ?? newRequestId(),
    actor: { type: "SYSTEM", actorId: `SYSTEM:${reason}` },
    accountRole: "ADMIN",
    participantRole: null,
    platformRoles: [],
    scope: "system",
  };
}

export async function withTenant<T>(
  ctx: Ctx,
  fn: (tx: Tx) => Promise<T>,
  opts?: { timeout?: number }
): Promise<T> {
  return basePrisma.$transaction(
    async (tx) => {
      const userId =
        ctx.actor.type === "USER" || ctx.actor.type === "API_KEY" ? ctx.actor.userId : "";
      await tx.$executeRaw`SELECT
        set_config('app.current_user', ${userId}, true),
        set_config('app.scope',        ${ctx.scope}, true),
        set_config('app.request_id',   ${ctx.requestId}, true)`;
      return fn(tx as unknown as Tx);
    },
    { isolationLevel: "ReadCommitted", timeout: opts?.timeout ?? 10_000 }
  );
}

export async function withSystem<T>(
  reason: string,
  fn: (tx: Tx) => Promise<T>,
  opts?: { timeout?: number; requestId?: string }
): Promise<T> {
  logger.debug({ reason, requestId: opts?.requestId }, "withSystem transaction");
  return withTenant(systemCtx(reason, opts?.requestId), fn, opts);
}

/**
 * Run a server-side bookkeeping write under the `system` RLS scope inside the caller's transaction,
 * then restore the caller's scope. Only use it AFTER the caller's authorization has been checked
 * (e.g. a consumed invitation token, a verified escrow participant): RLS stays strict everywhere else.
 */
export async function withSystemScope<T>(tx: Tx, ctx: Ctx, fn: () => Promise<T>): Promise<T> {
  await tx.$executeRaw`SELECT set_config('app.scope', 'system', true)`;
  try {
    return await fn();
  } finally {
    await tx.$executeRaw`SELECT set_config('app.scope', ${ctx.scope}, true)`;
  }
}
