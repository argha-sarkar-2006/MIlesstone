import { getAddress } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { buildDashboardsForRoles } from "./login";

export async function getMe(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Session user required");
  }
  const user = await tx.user.findUnique({
    where: { id: ctx.actor.userId },
    include: {
      platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
      walletLinks: true,
    },
  });
  if (!user) throw new ApiError("NOT_FOUND", "User not found");

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.accountRole,
    },
    platformRoles: user.platformRoleGrants.map((g) => ({
      id: g.id,
      role: g.role,
      walletAddress: g.walletAddress ? getAddress(g.walletAddress) : null,
    })),
    wallets: user.walletLinks.map((w) => ({
      id: w.id,
      address: getAddress(w.address),
      chainId: w.chainId,
      verifiedAt: w.verifiedAt.toISOString(),
    })),
    availableDashboards: buildDashboardsForRoles(
      user.platformRoleGrants.map((g) => g.role),
      user.accountRole
    ),
  };
}

export async function listMyWallets(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Session user required");
  }
  const rows = await tx.walletLink.findMany({
    where: { userId: ctx.actor.userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((w) => ({
    id: w.id,
    address: getAddress(w.address),
    chainId: w.chainId,
    verifiedAt: w.verifiedAt.toISOString(),
  }));
}
