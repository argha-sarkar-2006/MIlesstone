import { getAddress, type Address, type Hex } from "viem";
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
    evidenceRoot: Hex;
  }[];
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

export async function readEscrowSnapshot(
  dep: { address: Address },
  chainEscrowId: bigint,
  at?: bigint
): Promise<EscrowSnapshot> {
  const client = getPublicClient();
  const blockNumber = at ?? (await client.getBlockNumber());
  const contractAddr = getAddress(dep.address);
  const c = { address: contractAddr, abi: milestoneEscrowAbi, blockNumber } as const;

  const [block, paused, rawEscrow, rawMilestones] = await Promise.all([
    client.getBlock({ blockNumber }),
    client.readContract({ ...c, functionName: "paused" }),
    client.readContract({ ...c, functionName: "escrows", args: [chainEscrowId] }),
    client.readContract({ ...c, functionName: "getMilestones", args: [chainEscrowId] }),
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

  const rawDispute = await client.readContract({
    ...c,
    functionName: "disputes",
    args: [chainEscrowId, BigInt(e.current)],
  });

  const d = rawDispute as unknown as readonly [
    number,
    bigint,
    Address,
    bigint,
    boolean,
    boolean,
    Hex,
    Hex,
    number,
  ];

  const milestones = (
    rawMilestones as unknown as {
      amount: bigint;
      deadline: bigint;
      reviewDeadline: bigint;
      status: number;
      rejections: number;
      proofCid: string;
      evidenceRoot: Hex;
    }[]
  ).map((m) => ({
    amount: BigInt(m.amount),
    deadline: BigInt(m.deadline),
    reviewDeadline: BigInt(m.reviewDeadline),
    status: Number(m.status) as MilestoneStatusOn,
    rejections: Number(m.rejections),
    proofCid: m.proofCid,
    evidenceRoot: m.evidenceRoot,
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
    dispute: {
      tier: Number(d[0]) as DisputeTierOn,
      negotiationEnd: BigInt(d[1]),
      offerBy: getAddress(d[2]),
      offerFreelancer: BigInt(d[3]),
      hasOffer: Boolean(d[4]),
      aiEligible: Boolean(d[5]),
      aiReportHash: d[6],
      rulingHash: d[7],
      resolution: Number(d[8]) as ResolutionTypeOn,
    },
  };
}

export async function readContractBootMetadata(address: Address) {
  const client = getPublicClient();
  const contractAddr = getAddress(address);
  const c = { address: contractAddr, abi: milestoneEscrowAbi } as const;
  const [gracePeriod, negotiationWindow, domain, paused] = await Promise.all([
    client.readContract({ ...c, functionName: "gracePeriod" }),
    client.readContract({ ...c, functionName: "negotiationWindow" }),
    client.readContract({ ...c, functionName: "eip712Domain" }),
    client.readContract({ ...c, functionName: "paused" }),
  ]);
  const d = domain as unknown as readonly [Hex, string, string, bigint, Address, Hex, bigint[]];
  return {
    gracePeriodSec: Number(gracePeriod),
    negotiationWindowSec: Number(negotiationWindow),
    eip712Name: d[1],
    eip712Version: d[2],
    eip712ChainId: Number(d[3]),
    verifyingContract: getAddress(d[4]),
    paused: Boolean(paused),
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

export async function readUsedNonce(address: Address, nonce: bigint): Promise<boolean> {
  const client = getPublicClient();
  const res = await client.readContract({
    address: getAddress(address),
    abi: milestoneEscrowAbi,
    functionName: "usedNonces",
    args: [nonce],
  });
  return Boolean(res);
}

export async function readRulingDigestOnChain(
  address: Address,
  ruling: RulingTypedMessage
): Promise<Hex> {
  const client = getPublicClient();
  const res = await client.readContract({
    address: getAddress(address),
    abi: milestoneEscrowAbi,
    functionName: "rulingDigest",
    args: [ruling],
  });
  return res as Hex;
}
