import type { ContractDeployment } from "@prisma/client";
import { getAddress, keccak256, toBytes, type Address, type Hex } from "viem";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";
import { getRedis } from "../../shared/http/ratelimit";
import { getPublicClient } from "./clients";
import { registryAddress, resolverAddress, vaultAddress } from "./deployments";

export const ROLE_HASHES = {
  DEFAULT_ADMIN: "0x0000000000000000000000000000000000000000000000000000000000000000" as Hex,
  PAUSER: keccak256(toBytes("PAUSER_ROLE")),
  ARBITER: keccak256(toBytes("ARBITER_ROLE")),
  SETTLEMENT_SIGNER: keccak256(toBytes("SETTLEMENT_SIGNER_ROLE")),
  AUTOMATION: keccak256(toBytes("AUTOMATION_ROLE")),
  EVIDENCE_ANCHOR: keccak256(toBytes("EVIDENCE_ANCHOR_ROLE")),
} as const;

export type OnchainRoleKey = keyof typeof ROLE_HASHES;

const HASH_TO_NAME = new Map<string, OnchainRoleKey>(
  Object.entries(ROLE_HASHES).map(([k, v]) => [v.toLowerCase(), k as OnchainRoleKey])
);

export function roleNameFromHash(roleHash: string): OnchainRoleKey | null {
  return HASH_TO_NAME.get(roleHash.toLowerCase()) ?? null;
}

/** Which of the three split contracts a role check targets. */
export type RoleContract = "vault" | "resolver" | "registry";

type RoleDeployment = Pick<
  ContractDeployment,
  "id" | "chainId" | "address" | "disputeResolverAddress" | "evidenceRegistryAddress"
>;

/**
 * Default contract that holds each role in the split deployment:
 * ARBITER / SETTLEMENT_SIGNER on the DisputeResolver, EVIDENCE_ANCHOR on the EvidenceRegistry,
 * AUTOMATION on the vault (autoRelease) unless `resolver` is asked for (recordAIReview).
 * DEFAULT_ADMIN / PAUSER exist on all three; they default to the vault.
 */
const DEFAULT_ROLE_CONTRACT: Record<OnchainRoleKey, RoleContract> = {
  DEFAULT_ADMIN: "vault",
  PAUSER: "vault",
  ARBITER: "resolver",
  SETTLEMENT_SIGNER: "resolver",
  AUTOMATION: "vault",
  EVIDENCE_ANCHOR: "registry",
};

/** Contract address a role check must target. Throws FEATURE_DISABLED if resolver/registry is unregistered. */
export function roleContractAddress(
  dep: RoleDeployment,
  role: OnchainRoleKey,
  on: RoleContract = DEFAULT_ROLE_CONTRACT[role]
): Address {
  if (on === "resolver") return resolverAddress(dep);
  if (on === "registry") return registryAddress(dep);
  return vaultAddress(dep);
}

/** `hasRole` on the contract of `dep` that holds `role` (see DEFAULT_ROLE_CONTRACT); `on` overrides it. */
export async function hasDeploymentRole(
  dep: RoleDeployment,
  role: OnchainRoleKey,
  account: Address,
  on?: RoleContract
): Promise<boolean> {
  return hasOnchainRole(roleContractAddress(dep, role, on), role, account);
}

/** Raw `hasRole` on one contract. Prefer `hasDeploymentRole` so the right contract is picked. */
export async function hasOnchainRole(
  contractAddress: Address,
  role: OnchainRoleKey,
  account: Address
): Promise<boolean> {
  const addr = getAddress(account);
  const contract = getAddress(contractAddress);
  const cacheKey = `role:${contract.toLowerCase()}:${role}:${addr.toLowerCase()}`;

  try {
    const cached = await getRedis().get(cacheKey);
    if (cached === "1") return true;
    if (cached === "0") return false;
  } catch {
    // ignore redis error and fall through to RPC
  }

  const res = await getPublicClient().readContract({
    address: contract,
    abi: milestoneEscrowAbi,
    functionName: "hasRole",
    args: [ROLE_HASHES[role], addr],
  });
  const granted = Boolean(res);

  try {
    await getRedis().set(cacheKey, granted ? "1" : "0", "EX", 60);
  } catch {
    // ignore redis error
  }
  return granted;
}
