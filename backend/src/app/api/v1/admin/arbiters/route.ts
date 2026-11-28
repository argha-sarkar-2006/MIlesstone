import { getAddress } from "viem";
import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { getDefaultDeployment, hasDeploymentRole } from "@/modules/blockchain";

const Input = z.object({
  grantId: z.string().uuid(),
  displayName: z.string().min(2).max(120),
  languages: z.array(z.string()).default(["en"]),
  qualifications: z.string().max(1000).optional(),
});

export const POST = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", idempotent: true, rateLimit: "write", input: Input, status: 201 },
  async ({ tx, input }) => {
    const grant = await tx.platformRoleGrant.findUnique({ where: { id: input.grantId } });
    if (!grant || grant.status !== "ACTIVE" || grant.role !== "ARBITER" || !grant.walletAddress) {
      throw new ApiError("INVALID_STATE", "Requires an ACTIVE ARBITER grant with walletAddress");
    }
    const wallet = await tx.walletLink.findUnique({ where: { address: grant.walletAddress } });
    if (!wallet || wallet.userId !== grant.userId) {
      throw new ApiError("WALLET_NOT_LINKED", "Grant wallet must be SIWE-linked by the user");
    }
    const dep = await getDefaultDeployment(tx);
    // ARBITER_ROLE lives on the DisputeResolver (the EIP-712 verifyingContract).
    const hasRole = await hasDeploymentRole(dep, "ARBITER", getAddress(grant.walletAddress));
    if (!hasRole) {
      throw new ApiError("SIGNER_NOT_AUTHORIZED", "Wallet does not hold ARBITER_ROLE on-chain");
    }
    return tx.arbiterProfile.create({
      data: {
        userId: grant.userId,
        displayName: input.displayName,
        walletAddress: grant.walletAddress,
        qualifications: input.qualifications ?? null,
        languages: input.languages,
        status: "ACTIVE",
        onChainRoleVerifiedAt: new Date(),
      },
    });
  }
);
