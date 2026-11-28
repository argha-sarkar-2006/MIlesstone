import type { ArbitrationDecision, SettlementAuthorization, SettlementInstruction } from "@prisma/client";

export interface SettlementAdapter {
  readonly rail: "TESTNET_SEPOLIA" | "TESTNET_LOCAL" | "PROVIDER_INR";
  readonly isRealMoney: boolean;
  precheck(instr: SettlementInstruction): Promise<{ ok: true } | { ok: false; code: string; detail?: unknown }>;
  execute(
    instr: SettlementInstruction,
    ctx: { authorization?: SettlementAuthorization; decision?: ArbitrationDecision }
  ): Promise<{ chainTxId: string }>;
  reconcile(instr: SettlementInstruction): Promise<{ matched: boolean; diffs: string[] }>;
  payoutStatus(a: {
    deploymentId: string;
    walletAddress: string;
  }): Promise<{ claimableWei: string; paidOutWei: string }>;
}
