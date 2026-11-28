import { getAddress } from "viem";
import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { getDefaultDeployment, hasOnchainRole } from "@/modules/blockchain";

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
    const hasRole = await hasOnchainRole(
      getAddress(dep.address),
      "SETTLEMENT_SIGNER",
      getAddress(grant.walletAddress)
    );
    if (!hasRole) {
      throw new ApiError("SIGNER_NOT_AUTHORIZED", "Wallet does not hold SETTLEMENT_SIGNER_ROLE on-chain");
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
