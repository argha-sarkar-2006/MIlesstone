import { getAddress } from "viem";
import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { getDefaultDeployment, hasDeploymentRole } from "@/modules/blockchain";

const Input = z.object({
  grantId: z.string().uuid(),
  tier: z.enum(["PRIMARY", "BACKUP"]).default("PRIMARY"),
});

export const POST = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", idempotent: true, rateLimit: "write", input: Input, status: 201 },
  async ({ tx, input }) => {
    const grant = await tx.platformRoleGrant.findUnique({ where: { id: input.grantId } });
    if (!grant || grant.status !== "ACTIVE" || grant.role !== "SETTLEMENT_SIGNER" || !grant.walletAddress) {
      throw new ApiError("INVALID_STATE", "Requires an ACTIVE SETTLEMENT_SIGNER grant with walletAddress");
    }
    const wallet = await tx.walletLink.findUnique({ where: { address: grant.walletAddress } });
    if (!wallet || wallet.userId !== grant.userId) {
      throw new ApiError("WALLET_NOT_LINKED", "Grant wallet must be SIWE-linked by the user");
    }
    const dep = await getDefaultDeployment(tx);
    // SETTLEMENT_SIGNER_ROLE lives on the DisputeResolver.
    const hasRole = await hasDeploymentRole(dep, "SETTLEMENT_SIGNER", getAddress(grant.walletAddress));
    if (!hasRole) {
      throw new ApiError("SIGNER_NOT_AUTHORIZED", "Wallet does not hold SETTLEMENT_SIGNER_ROLE on-chain");
    }
    // Separation of duties: the settlement signer key must differ from every arbiter key.
    const [isArbiterOnChain, arbiterProfile] = await Promise.all([
      hasDeploymentRole(dep, "ARBITER", getAddress(grant.walletAddress)),
      tx.arbiterProfile.findFirst({ where: { walletAddress: grant.walletAddress } }),
    ]);
    if (isArbiterOnChain || arbiterProfile) {
      throw new ApiError("CONFLICT_OF_INTEREST", "Settlement signer wallet must differ from any arbiter wallet");
    }
    return tx.settlementSignerProfile.create({
      data: {
        userId: grant.userId,
        walletAddress: grant.walletAddress,
        tier: input.tier,
        active: true,
        onChainRoleVerifiedAt: new Date(),
      },
    });
  }
);
