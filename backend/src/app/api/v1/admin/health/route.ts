import { getAddress, type Address } from "viem";
import type { ContractDeployment } from "@prisma/client";
import { route } from "@/shared/http/route";
import { toMoneyString } from "@/shared/money";
import { getPublicClient } from "@/modules/blockchain";
import { milestoneEscrowAbi } from "@/generated/milestoneEscrow";
import { disputeResolverAbi } from "@/generated/disputeResolver";
import { evidenceRegistryAbi } from "@/generated/evidenceRegistry";

/** `paused()` on one contract; null if unregistered or the RPC call fails. */
async function readPaused(
  address: string | null,
  abi: typeof milestoneEscrowAbi | typeof disputeResolverAbi | typeof evidenceRegistryAbi
): Promise<boolean | null> {
  if (!address) return null;
  try {
    const res = await getPublicClient().readContract({
      address: getAddress(address) as Address,
      abi: abi as typeof milestoneEscrowAbi,
      functionName: "paused",
    });
    return Boolean(res);
  } catch {
    return null;
  }
}

async function readOnChainPaused(d: ContractDeployment) {
  const [vault, resolver, registry] = await Promise.all([
    readPaused(d.address, milestoneEscrowAbi),
    readPaused(d.disputeResolverAddress, disputeResolverAbi),
    readPaused(d.evidenceRegistryAddress, evidenceRegistryAbi),
  ]);
  return { vault, resolver, registry };
}

export const GET = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", rateLimit: "read" },
  async ({ tx }) => {
    const [deployments, relayers, unpublishedOutbox] = await Promise.all([
      tx.contractDeployment.findMany({ include: { cursor: true } }),
      tx.relayerAccount.findMany(),
      tx.outboxEvent.count({ where: { publishedAt: null } }),
    ]);
    const onChainPaused = await Promise.all(deployments.map((d) => readOnChainPaused(d)));

    return {
      deployments: deployments.map((d, i) => ({
        id: d.id,
        chainId: d.chainId,
        address: d.address,
        disputeResolverAddress: d.disputeResolverAddress,
        evidenceRegistryAddress: d.evidenceRegistryAddress,
        acceptsNewEscrows: d.acceptsNewEscrows,
        knownIssues: d.knownIssues,
        pausedAt: d.pausedAt?.toISOString() ?? null,
        // Live `paused()` per contract; null = not registered or RPC unavailable.
        paused: onChainPaused[i],
        lastProcessedBlock: d.cursor?.lastProcessedBlock?.toString() ?? null,
      })),
      relayers: relayers.map((r) => ({
        role: r.role,
        address: r.address,
        nextNonce: r.nextNonce,
        lastBalanceWei: r.lastBalanceWei ? toMoneyString(r.lastBalanceWei) : null,
      })),
      unpublishedOutbox,
    };
  }
);
