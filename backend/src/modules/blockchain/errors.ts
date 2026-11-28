import { BaseError, ContractFunctionRevertedError, decodeErrorResult } from "viem";
import type { ApiErrorCode } from "../../shared/http/errors";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";

export type RelayRevertClass =
  | "benign_race"
  | "too_early"
  | "paused"
  | "config"
  | "contract_defect"
  | "expired"
  | "invalid_instruction"
  | "unknown";

const ERROR_TO_API_CODE: Record<string, ApiErrorCode> = {
  WrongEscrowStatus: "CHAIN_PRECONDITION_FAILED",
  WrongMilestoneStatus: "CHAIN_PRECONDITION_FAILED",
  WrongTier: "CHAIN_PRECONDITION_FAILED",
  EscrowNotFound: "CHAIN_PRECONDITION_FAILED",
  NoOffer: "CHAIN_PRECONDITION_FAILED",
  NothingToWithdraw: "CHAIN_PRECONDITION_FAILED",
  DeadlineNotPassed: "CHAIN_PRECONDITION_FAILED",
  NegotiationOpen: "CHAIN_PRECONDITION_FAILED",
  NotClient: "WALLET_MISMATCH",
  NotFreelancer: "WALLET_MISMATCH",
  NotParty: "WALLET_MISMATCH",
  CannotAcceptOwnOffer: "WALLET_MISMATCH",
  InvalidFreelancer: "WALLET_MISMATCH",
  DeadlinePassed: "DEADLINE_PASSED",
  NegotiationClosed: "NEGOTIATION_CLOSED",
  NonceUsed: "NONCE_USED",
  RulingExpired: "RULING_EXPIRED",
  InvalidAmounts: "VALIDATION_FAILED",
  InvalidWindow: "VALIDATION_FAILED",
  EmptyProof: "VALIDATION_FAILED",
  OfferTooHigh: "VALIDATION_FAILED",
  AllocationMismatch: "ALLOCATION_MISMATCH",
  RulingMismatch: "ALLOCATION_MISMATCH",
  InvalidSignature: "SIGNATURE_INVALID",
  SignerNotAuthorized: "SIGNER_NOT_AUTHORIZED",
  AccessControlUnauthorizedAccount: "SIGNER_NOT_AUTHORIZED",
  SameSigner: "SAME_SIGNER",
  EnforcedPause: "CONTRACT_PAUSED",
  TransferFailed: "CHAIN_SIMULATION_REVERTED",
  WrongResolutionType: "CHAIN_SIMULATION_REVERTED",
};

const ERROR_TO_RELAY_CLASS: Record<string, RelayRevertClass> = {
  WrongEscrowStatus: "benign_race",
  WrongMilestoneStatus: "benign_race",
  WrongTier: "benign_race",
  NonceUsed: "benign_race",
  DeadlineNotPassed: "too_early",
  NegotiationOpen: "too_early",
  EnforcedPause: "paused",
  AccessControlUnauthorizedAccount: "config",
  AllocationMismatch: "contract_defect",
  RulingExpired: "expired",
  InvalidSignature: "invalid_instruction",
  SignerNotAuthorized: "invalid_instruction",
  SameSigner: "invalid_instruction",
  RulingMismatch: "invalid_instruction",
  InvalidMilestone: "invalid_instruction", // EvidenceRegistry.anchorEvidence: milestone/escrow does not exist
};

export function extractContractErrorName(err: unknown): string | null {
  if (err instanceof BaseError) {
    const revertErr = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revertErr instanceof ContractFunctionRevertedError && revertErr.data) {
      return revertErr.data.errorName;
    }
    const rawData = (err as unknown as { data?: `0x${string}` }).data;
    if (typeof rawData === "string" && rawData.startsWith("0x")) {
      try {
        const decoded = decodeErrorResult({ abi: milestoneEscrowAbi, data: rawData });
        return decoded.errorName;
      } catch {
        return null;
      }
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  for (const known of Object.keys(ERROR_TO_API_CODE)) {
    if (msg.includes(known)) return known;
  }
  return null;
}

export function mapContractErrorToApiCode(errorName: string | null): ApiErrorCode {
  if (!errorName) return "CHAIN_SIMULATION_REVERTED";
  return ERROR_TO_API_CODE[errorName] ?? "CHAIN_SIMULATION_REVERTED";
}

export function classifyRelayRevert(errorName: string | null): RelayRevertClass {
  if (!errorName) return "unknown";
  return ERROR_TO_RELAY_CLASS[errorName] ?? "unknown";
}
