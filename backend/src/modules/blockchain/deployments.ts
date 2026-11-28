import type { ContractDeployment } from "@prisma/client";
import { getAddress, type Address } from "viem";
import type { Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";

export const DR1_ISSUE = "RESOLVE_DISPUTE_ALWAYS_REVERTS";

export function isDr1Deployment(dep: Pick<ContractDeployment, "knownIssues">): boolean {
  return dep.knownIssues.includes(DR1_ISSUE);
}

type SplitDeployment = Pick<
  ContractDeployment,
  "id" | "chainId" | "address" | "disputeResolverAddress" | "evidenceRegistryAddress"
>;

/** MilestoneEscrow vault: lifecycle, timers, credits/withdraw, autoRelease. */
export function vaultAddress(dep: Pick<ContractDeployment, "address">): Address {
  return getAddress(dep.address);
}

/** DisputeResolver: disputes(), offers, recordAIReview, resolveDispute, usedNonces, rulingDigest. */
export function resolverAddress(dep: SplitDeployment): Address {
  if (!dep.disputeResolverAddress) {
    throw new ApiError(
      "FEATURE_DISABLED",
      `Contract deployment ${dep.id} (${dep.address}) has no DisputeResolver address registered`
    );
  }
  return getAddress(dep.disputeResolverAddress);
}

/** EvidenceRegistry: anchorEvidence / evidenceRoots. */
export function registryAddress(dep: SplitDeployment): Address {
  if (!dep.evidenceRegistryAddress) {
    throw new ApiError(
      "FEATURE_DISABLED",
      `Contract deployment ${dep.id} (${dep.address}) has no EvidenceRegistry address registered`
    );
  }
  return getAddress(dep.evidenceRegistryAddress);
}

/** EIP-712 domain target: the DisputeResolver is the verifyingContract (domain "MilestoneLock","1"). */
export function eip712Target(dep: SplitDeployment): { chainId: number; address: Address } {
  return { chainId: dep.chainId, address: resolverAddress(dep) };
}

/** Every contract address the deployment owns (vault, resolver, registry; checksummed), for tx `to` checks and getLogs. */
export function deploymentAddresses(dep: SplitDeployment): Address[] {
  return [dep.address, dep.disputeResolverAddress, dep.evidenceRegistryAddress]
    .filter((a): a is string => Boolean(a))
    .map((a) => getAddress(a));
}

export async function getDefaultDeployment(tx: Tx): Promise<ContractDeployment> {
  const preferred = process.env.ESCROW_CONTRACT_ADDRESS?.toLowerCase();
  if (preferred) {
    const exact = await tx.contractDeployment.findFirst({
      where: { address: preferred, acceptsNewEscrows: true },
    });
    if (exact) return exact;
  }
  const fallback = await tx.contractDeployment.findFirst({
    where: { acceptsNewEscrows: true },
    orderBy: { createdAt: "desc" },
  });
  if (!fallback) {
    throw new ApiError("FEATURE_DISABLED", "No active contract deployment configured");
  }
  return fallback;
}

export async function getDeploymentOrThrow(tx: Tx, deploymentId: string): Promise<ContractDeployment> {
  const dep = await tx.contractDeployment.findUnique({ where: { id: deploymentId } });
  if (!dep) {
    throw new ApiError("NOT_FOUND", "Contract deployment not found");
  }
  return dep;
}

export async function listAllDeployments(tx: Tx): Promise<ContractDeployment[]> {
  return tx.contractDeployment.findMany({ orderBy: { createdAt: "asc" } });
}
