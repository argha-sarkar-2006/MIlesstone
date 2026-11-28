import type { PlatformRole } from "@prisma/client";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { record as auditRecord } from "../audit";

export async function proposePlatformRole(
  ctx: Ctx,
  tx: Tx,
  input: { userId: string; role: PlatformRole; walletAddress?: string; reason?: string }
) {
  if (ctx.actor.type !== "USER" || !ctx.platformRoles.includes("SUPER_ADMIN")) {
    throw new ApiError("FORBIDDEN", "Only SUPER_ADMIN can propose platform roles");
  }
  if ((input.role === "ARBITER" || input.role === "SETTLEMENT_SIGNER") && !input.walletAddress) {
    throw new ApiError("VALIDATION_FAILED", "walletAddress is required for ARBITER or SETTLEMENT_SIGNER");
  }

  const existingActive = await tx.platformRoleGrant.findMany({
    where: { userId: input.userId, status: "ACTIVE", revokedAt: null },
  });
  for (const g of existingActive) {
    if (
      (input.role === "ARBITER" && (g.role === "SETTLEMENT_SIGNER" || g.role === "SUPER_ADMIN")) ||
      (input.role === "SETTLEMENT_SIGNER" && (g.role === "ARBITER" || g.role === "SUPER_ADMIN")) ||
      (input.role === "SUPER_ADMIN" && (g.role === "ARBITER" || g.role === "SETTLEMENT_SIGNER"))
    ) {
      throw new ApiError("FORBIDDEN", `Conflicting active platform role ${g.role}`);
    }
  }

  const grant = await tx.platformRoleGrant.create({
    data: {
      userId: input.userId,
      role: input.role,
      status: "PROPOSED",
      walletAddress: input.walletAddress?.toLowerCase() ?? null,
      grantedById: ctx.actor.userId,
      reason: input.reason ?? null,
    },
  });

  await auditRecord(
    tx,
    {
      action: "platform_role.proposed",
      entityType: "platform_role_grant",
      entityId: grant.id,
      toState: "PROPOSED",
      reason: input.reason ?? null,
    },
    ctx
  );

  return grant;
}

export async function approvePlatformRole(ctx: Ctx, tx: Tx, grantId: string) {
  if (ctx.actor.type !== "USER" || !ctx.platformRoles.includes("SUPER_ADMIN")) {
    throw new ApiError("FORBIDDEN", "Only SUPER_ADMIN can approve platform roles");
  }
  const grant = await tx.platformRoleGrant.findUnique({ where: { id: grantId } });
  if (!grant) throw new ApiError("NOT_FOUND", "Platform role grant not found");
  if (grant.status !== "PROPOSED") {
    throw new ApiError("INVALID_STATE", "Only PROPOSED grants can be approved");
  }
  if (grant.grantedById === ctx.actor.userId) {
    throw new ApiError("FORBIDDEN", "Approver must differ from proposer (two-person control)");
  }

  const updated = await tx.platformRoleGrant.update({
    where: { id: grant.id },
    data: {
      status: "ACTIVE",
      activeKey: `${grant.userId}:${grant.role}`,
      approvedById: ctx.actor.userId,
      approvedAt: new Date(),
    },
  });

  await auditRecord(
    tx,
    {
      action: "platform_role.approved",
      entityType: "platform_role_grant",
      entityId: grant.id,
      fromState: "PROPOSED",
      toState: "ACTIVE",
    },
    ctx
  );

  return updated;
}

export async function rejectOrRevokePlatformRole(
  ctx: Ctx,
  tx: Tx,
  grantId: string,
  action: "REJECT" | "REVOKE",
  reason?: string
) {
  if (ctx.actor.type !== "USER" || !ctx.platformRoles.includes("SUPER_ADMIN")) {
    throw new ApiError("FORBIDDEN", "Only SUPER_ADMIN can modify platform roles");
  }
  const grant = await tx.platformRoleGrant.findUnique({ where: { id: grantId } });
  if (!grant) throw new ApiError("NOT_FOUND", "Platform role grant not found");

  const nextStatus = action === "REJECT" ? "REJECTED" : "REVOKED";
  const updated = await tx.platformRoleGrant.update({
    where: { id: grant.id },
    data: {
      status: nextStatus,
      activeKey: null,
      revokedAt: action === "REVOKE" ? new Date() : null,
      revokedById: action === "REVOKE" ? ctx.actor.userId : null,
      reason: reason ?? grant.reason,
    },
  });

  await auditRecord(
    tx,
    {
      action: `platform_role.${nextStatus.toLowerCase()}`,
      entityType: "platform_role_grant",
      entityId: grant.id,
      fromState: grant.status,
      toState: nextStatus,
      reason: reason ?? null,
    },
    ctx
  );

  return updated;
}
