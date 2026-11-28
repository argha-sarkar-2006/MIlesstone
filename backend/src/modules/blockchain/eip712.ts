import {
  getAddress,
  hashTypedData,
  recoverTypedDataAddress,
  type Address,
  type Hex,
} from "viem";

/**
 * EIP-712 domain ("MilestoneLock", "1"). `dep.address` is the verifyingContract, which is the
 * DisputeResolver (not the vault) since the 3-contract split. Build the argument with
 * `eip712Target(dep)` from ./deployments.
 */
export const milestoneLockDomain = (dep: { chainId: number; address: Address }) =>
  ({
    name: "MilestoneLock",
    version: "1",
    chainId: dep.chainId,
    verifyingContract: getAddress(dep.address),
  }) as const;

export const rulingTypes = {
  Ruling: [
    { name: "escrowId", type: "uint256" },
    { name: "milestoneId", type: "uint256" },
    { name: "freelancerAmount", type: "uint256" },
    { name: "clientAmount", type: "uint256" },
    { name: "rulingHash", type: "bytes32" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "resolutionType", type: "uint8" },
  ],
} as const;

export const authorizationTypes = {
  SettlementAuthorization: [{ name: "rulingDigest", type: "bytes32" }],
} as const;

export type RulingTypedMessage = {
  escrowId: bigint;
  milestoneId: bigint;
  freelancerAmount: bigint;
  clientAmount: bigint;
  rulingHash: Hex;
  nonce: bigint;
  deadline: bigint;
  resolutionType: number;
};

export function computeRulingDigest(
  dep: { chainId: number; address: Address },
  ruling: RulingTypedMessage
): Hex {
  return hashTypedData({
    domain: milestoneLockDomain(dep),
    types: rulingTypes,
    primaryType: "Ruling",
    message: ruling,
  });
}

export function computeAuthorizationDigest(
  dep: { chainId: number; address: Address },
  rulingDigest: Hex
): Hex {
  return hashTypedData({
    domain: milestoneLockDomain(dep),
    types: authorizationTypes,
    primaryType: "SettlementAuthorization",
    message: { rulingDigest },
  });
}

export async function recoverRulingSigner(
  dep: { chainId: number; address: Address },
  ruling: RulingTypedMessage,
  signature: Hex
): Promise<Address> {
  const recovered = await recoverTypedDataAddress({
    domain: milestoneLockDomain(dep),
    types: rulingTypes,
    primaryType: "Ruling",
    message: ruling,
    signature,
  });
  return getAddress(recovered);
}

export async function recoverAuthorizationSigner(
  dep: { chainId: number; address: Address },
  rulingDigest: Hex,
  signature: Hex
): Promise<Address> {
  const recovered = await recoverTypedDataAddress({
    domain: milestoneLockDomain(dep),
    types: authorizationTypes,
    primaryType: "SettlementAuthorization",
    message: { rulingDigest },
    signature,
  });
  return getAddress(recovered);
}
