import { encodeAbiParameters, getAddress, keccak256, parseAbiParameters, type Address, type Hex } from "viem";
import { canonicalJson, keccak256Canonical } from "../../shared/canonical";
import type { AcceptanceCriterion } from "../../shared/http/schemas";

export function computeTermsHash(input: {
  escrowId: string;
  title: string;
  description: string | null;
  clientAddress: string;
  freelancerAddress: string | null;
  isOpenInvite: boolean;
  workWindowSec: number;
  reviewWindowSec: number;
  milestones: {
    index: number;
    title: string;
    description: string | null;
    amountWei: string;
    acceptanceCriteria: AcceptanceCriterion[];
  }[];
}): Hex {
  return keccak256Canonical({
    schema: "milestonelock.terms.v1",
    escrowId: input.escrowId,
    title: input.title,
    description: input.description,
    clientAddress: input.clientAddress.toLowerCase(),
    freelancerAddress: input.freelancerAddress?.toLowerCase() ?? null,
    isOpenInvite: input.isOpenInvite,
    workWindowSec: input.workWindowSec,
    reviewWindowSec: input.reviewWindowSec,
    milestones: input.milestones.map((m) => ({
      index: m.index,
      title: m.title,
      description: m.description,
      amountWei: m.amountWei,
      acceptanceCriteria: m.acceptanceCriteria,
    })),
  });
}

export function computeFundingFingerprint(input: {
  chainId: number;
  contractAddress: Address;
  clientAddress: Address;
  freelancerAddress: Address;
  amountsWei: bigint[];
  workWindowSec: number;
  reviewWindowSec: number;
}): Hex {
  return keccak256(
    encodeAbiParameters(
      parseAbiParameters("uint256, address, address, address, uint256[], uint64, uint64"),
      [
        BigInt(input.chainId),
        getAddress(input.contractAddress),
        getAddress(input.clientAddress),
        getAddress(input.freelancerAddress),
        input.amountsWei,
        BigInt(input.workWindowSec),
        BigInt(input.reviewWindowSec),
      ]
    )
  );
}

export function buildRejectionReasonRef(reasonCode: string, privateText: string): string {
  const hashHex = keccak256Canonical({ reasonCode, privateText }).slice(2);
  return `mlk1:rej:${reasonCode}:${hashHex}`;
}

export function areCriteriaStructured(criteria: AcceptanceCriterion[]): boolean {
  return criteria.length > 0 && criteria.every((c) => c.kind === "OBJECTIVE" && c.checkMethod !== null);
}

export function computeCriteriaHash(criteria: AcceptanceCriterion[]): Hex {
  return keccak256(Buffer.from(canonicalJson(criteria), "utf8"));
}
