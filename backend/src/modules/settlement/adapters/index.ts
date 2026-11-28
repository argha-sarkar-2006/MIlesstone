import type { ArbitrationDecision, SettlementAuthorization, SettlementInstruction } from "@prisma/client";
import { CashfreeSandboxAdapter } from "./cashfree";
import { SepoliaSettlementAdapter } from "./sepolia";

export type SettlementRail = "TESTNET_SEPOLIA" | "TESTNET_LOCAL" | "PROVIDER_INR";

export interface SettlementAdapter {
  readonly rail: SettlementRail;
  readonly isRealMoney: boolean;
  precheck(instr: SettlementInstruction): Promise<{ ok: true } | { ok: false; code: string; detail?: unknown }>;
  execute(
    instr: SettlementInstruction,
    ctx: { authorization?: SettlementAuthorization; decision?: ArbitrationDecision }
  ): Promise<{ settlementRef: string; chainTxId?: string }>;
  reconcile(instr: SettlementInstruction): Promise<{ matched: boolean; diffs: string[] }>;
  payoutStatus(a: {
    deploymentId?: string;
    walletAddress?: string;
    escrowId?: string;
    userId?: string;
  }): Promise<{ claimableWei: string; paidOutWei: string }>;
}

/**
 * Returns the SettlementAdapter implementation matching the escrow rail.
 */
export function getSettlementAdapter(rail: SettlementRail): SettlementAdapter {
  if (rail === "PROVIDER_INR") {
    return new CashfreeSandboxAdapter();
  }
  return new SepoliaSettlementAdapter(rail);
}
