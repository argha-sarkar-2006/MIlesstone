import { getAddress, type Address, type Hex } from "viem";
import { disputeResolverAbi } from "../../generated/disputeResolver";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";
import { getPublicClient } from "./clients";
import type { RulingTypedMessage } from "./eip712";

export enum EscrowStatusOn {
  Open = 0,
  Active = 1,
  Completed = 2,
  Refunded = 3,
  Cancelled = 4,
}

export enum MilestoneStatusOn {
  Pending = 0,
  Submitted = 1,
  Released = 2,
  Refunded = 3,
  Disputed = 4,
}

export enum DisputeTierOn {
  None = 0,
  Negotiation = 1,
  Arbitration = 2,
  Settled = 3,
}

export enum ResolutionTypeOn {
  MutualSettlement = 0,
  HumanArbitration = 1,
  ObjectiveSilence = 2,
  Refund = 3,
}

export type EscrowSnapshot = {
  blockNumber: bigint;
  blockTimestamp: bigint;
  paused: boolean;
  escrow: {
    client: Address;
    freelancer: Address;
    workWindow: bigint;
    reviewWindow: bigint;
    current: number;
    status: EscrowStatusOn;
    total: bigint;
  };
  milestones: {
    amount: bigint;
    deadline: bigint;
    reviewDeadline: bigint;
    status: MilestoneStatusOn;
    rejections: number;
    proofCid: string;
  }[];
  /** Dispute record for the current milestone, read from the DisputeResolver. */
  dispute?: {
    tier: DisputeTierOn;
    negotiationEnd: bigint;
    offerBy: Address;
    offerFreelancer: bigint;
    hasOffer: boolean;
    aiEligible: boolean;
    aiReportHash: Hex;
    rulingHash: Hex;
    resolution: ResolutionTypeOn;
  };
};

/**
 * Vault state (escrow, milestones, paused) plus the current milestone's dispute from the
 * DisputeResolver. `dep.address` is the vault. Pass `disputeResolverAddress` (the
 * ContractDeployment row works as-is); if absent, the resolver is read from the vault's
 * `disputeResolver()` view.
 */
export async function readEscrowSnapshot(
  dep: { address: string; disputeResolverAddress?: string | null },
  chainEscrowId: bigint,
  at?: bigint
): Promise<EscrowSnapshot> {
  const client = getPublicClient();
  const blockNumber = at ?? (await client.getBlockNumber());
  const contractAddr = getAddress(dep.address);
  const c = { address: contractAddr, abi: milestoneEscrowAbi, blockNumber } as const;

  const [block, paused, rawEscrow, rawMilestones, resolverAddr] = await Promise.all([
    client.getBlock({ blockNumber }),
    client.readContract({ ...c, functionName: "paused" }),
    client.readContract({ ...c, functionName: "escrows", args: [chainEscrowId] }),
    client.readContract({ ...c, functionName: "getMilestones", args: [chainEscrowId] }),
    dep.disputeResolverAddress
      ? Promise.resolve(getAddress(dep.disputeResolverAddress))
      : client.readContract({ ...c, functionName: "disputeResolver" }).then((a) => getAddress(a as Address)),
  ]);

  const e = rawEscrow as unknown as {
    client: Address;
    freelancer: Address;
    workWindow: bigint;
    reviewWindow: bigint;
    current: number;
    status: number;
    total: bigint;
  };

  const dispute = await readDispute(resolverAddr, chainEscrowId, Number(e.current), blockNumber);

  const milestones = (
    rawMilestones as unknown as {
      amount: bigint;
      deadline: bigint;
      reviewDeadline: bigint;
      status: number;
      rejections: number;
      proofCid: string;
    }[]
  ).map((m) => ({
    amount: BigInt(m.amount),
    deadline: BigInt(m.deadline),
    reviewDeadline: BigInt(m.reviewDeadline),
    status: Number(m.status) as MilestoneStatusOn,
    rejections: Number(m.rejections),
    proofCid: m.proofCid,
  }));

  return {
    blockNumber,
    blockTimestamp: block.timestamp,
    paused: Boolean(paused),
    escrow: {
      client: getAddress(e.client),
      freelancer: getAddress(e.freelancer),
      workWindow: BigInt(e.workWindow),
      reviewWindow: BigInt(e.reviewWindow),
      current: Number(e.current),
      status: Number(e.status) as EscrowStatusOn,
      total: BigInt(e.total),
    },
    milestones,
    dispute,
  };
}

export type OnChainDispute = NonNullable<EscrowSnapshot["dispute"]>;

/**
 * `disputes(id, milestoneIndex)` on the DisputeResolver (the vault no longer stores disputes).
 * Pass `resolverAddress(dep)`. An undisputed milestone returns tier `None`.
 */
export async function readDispute(
  resolver: Address,
  chainEscrowId: bigint,
  milestoneIndex: number,
  blockNumber?: bigint
): Promise<OnChainDispute> {
  const raw = await getPublicClient().readContract({
    address: getAddress(resolver),
    abi: disputeResolverAbi,
    ...(blockNumber !== undefined ? { blockNumber } : {}),
    functionName: "disputes",
    args: [chainEscrowId, BigInt(milestoneIndex)],
  });
  const d = raw as unknown as readonly [number, bigint, Address, bigint, boolean, boolean, Hex, Hex, number];
  return {
    tier: Number(d[0]) as DisputeTierOn,
    negotiationEnd: BigInt(d[1]),
    offerBy: getAddress(d[2]),
    offerFreelancer: BigInt(d[3]),
    hasOffer: Boolean(d[4]),
    aiEligible: Boolean(d[5]),
    aiReportHash: d[6],
    rulingHash: d[7],
    resolution: Number(d[8]) as ResolutionTypeOn,
  };
}

/** `paused()` on the DisputeResolver: proposeOffer/acceptOffer/recordAIReview/resolveDispute are whenNotPaused there. */
export async function readResolverPaused(resolver: Address): Promise<boolean> {
  const res = await getPublicClient().readContract({
    address: getAddress(resolver),
    abi: disputeResolverAbi,
    functionName: "paused",
  });
  return Boolean(res);
}

/**
 * Boot metadata for a split deployment: `gracePeriod` + `paused` from the vault;
 * `negotiationWindow`, `eip712Domain` and `paused` from the DisputeResolver (the EIP-712
 * verifyingContract). `vaultDisputeResolver` is the resolver the vault is wired to, so callers
 * can check it matches `addrs.resolver`.
 */
export async function readContractBootMetadata(addrs: { vault: Address; resolver: Address }) {
  const client = getPublicClient();
  const v = { address: getAddress(addrs.vault), abi: milestoneEscrowAbi } as const;
  const r = { address: getAddress(addrs.resolver), abi: disputeResolverAbi } as const;
  const [gracePeriod, paused, vaultDisputeResolver, negotiationWindow, domain, resolverPaused] =
    await Promise.all([
      client.readContract({ ...v, functionName: "gracePeriod" }),
      client.readContract({ ...v, functionName: "paused" }),
      client.readContract({ ...v, functionName: "disputeResolver" }),
      client.readContract({ ...r, functionName: "negotiationWindow" }),
      client.readContract({ ...r, functionName: "eip712Domain" }),
      client.readContract({ ...r, functionName: "paused" }),
    ]);
  const d = domain as unknown as readonly [Hex, string, string, bigint, Address, Hex, bigint[]];
  return {
    gracePeriodSec: Number(gracePeriod),
    negotiationWindowSec: Number(negotiationWindow),
    eip712Name: d[1],
    eip712Version: d[2],
    eip712ChainId: Number(d[3]),
    verifyingContract: getAddress(d[4]),
    vaultDisputeResolver: getAddress(vaultDisputeResolver as Address),
    paused: Boolean(paused),
    resolverPaused: Boolean(resolverPaused),
  };
}

export async function readCredits(address: Address, account: Address): Promise<bigint> {
  const client = getPublicClient();
  const res = await client.readContract({
    address: getAddress(address),
    abi: milestoneEscrowAbi,
    functionName: "credits",
    args: [getAddress(account)],
  });
  return BigInt(res as unknown as bigint);
}

/** `usedNonces(nonce)` on the DisputeResolver: pass `resolverAddress(dep)`, not the vault. */
export async function readUsedNonce(resolver: Address, nonce: bigint): Promise<boolean> {
  const client = getPublicClient();
  const res = await client.readContract({
    address: getAddress(resolver),
    abi: disputeResolverAbi,
    functionName: "usedNonces",
    args: [nonce],
  });
  return Boolean(res);
}

/** `rulingDigest(ruling)` on the DisputeResolver: pass `resolverAddress(dep)`, not the vault. */
export async function readRulingDigestOnChain(
  resolver: Address,
  ruling: RulingTypedMessage
): Promise<Hex> {
  const client = getPublicClient();
  const res = await client.readContract({
    address: getAddress(resolver),
    abi: disputeResolverAbi,
    functionName: "rulingDigest",
    args: [ruling],
  });
  return res as Hex;
}
