import { getAddress, type Address } from "viem";
import type { SettlementInstruction } from "@prisma/client";
import { withSystem } from "../../../shared/db/context";
import { toMoneyString } from "../../../shared/money";
import { readCredits, readEscrowSnapshot, readResolverPaused, resolverAddress } from "../../blockchain";
import type { SettlementAdapter } from "./index";

export class SepoliaSettlementAdapter implements SettlementAdapter {
  readonly rail: "TESTNET_SEPOLIA" | "TESTNET_LOCAL";
  readonly isRealMoney = false;

  constructor(rail: "TESTNET_SEPOLIA" | "TESTNET_LOCAL" = "TESTNET_SEPOLIA") {
    this.rail = rail;
  }

  async precheck(instr: SettlementInstruction) {
    const escrow = await withSystem("settlement.precheck", (tx) =>
      tx.escrow.findUnique({ where: { id: instr.escrowId }, include: { deployment: true } })
    );
    if (!escrow?.deployment || escrow.onChainEscrowId === null) {
      return { ok: false as const, code: "NOT_ON_CHAIN" };
    }
    if (!escrow.deployment.disputeResolverAddress) {
      return { ok: false as const, code: "FEATURE_DISABLED" };
    }
    // Vault state + dispute from the DisputeResolver; resolveDispute needs both unpaused.
    const [snap, resolverPaused] = await Promise.all([
      readEscrowSnapshot(escrow.deployment, BigInt(toMoneyString(escrow.onChainEscrowId))),
      readResolverPaused(resolverAddress(escrow.deployment)),
    ]);
    if (snap.paused || resolverPaused) return { ok: false as const, code: "CONTRACT_PAUSED" };
    return { ok: true as const };
  }

  async execute(instr: SettlementInstruction) {
    const row = await withSystem("settlement.exec_lookup", (tx) =>
      tx.chainTransaction.findFirst({
        where: { settlementInstructionId: instr.id },
        orderBy: { createdAt: "desc" },
      })
    );
    if (!row) throw new Error(`No chain_tx queued for instruction ${instr.id}`);
    return { chainTxId: row.id, settlementRef: row.id };
  }

  async reconcile(instr: SettlementInstruction) {
    const diffs: string[] = [];
    if (instr.status !== "CONFIRMED") diffs.push(`status=${instr.status}`);
    return { matched: diffs.length === 0, diffs };
  }

  async payoutStatus(a: { deploymentId?: string; walletAddress?: string }) {
    if (!a.deploymentId || !a.walletAddress) {
      return { claimableWei: "0", paidOutWei: "0" };
    }
    const deploymentId = a.deploymentId;
    const walletAddress = a.walletAddress;
    const dep = await withSystem("settlement.payout_dep", (tx) =>
      tx.contractDeployment.findUnique({ where: { id: deploymentId } })
    );
    if (!dep) return { claimableWei: "0", paidOutWei: "0" };
    const claimable = await readCredits(
      getAddress(dep.address) as Address,
      getAddress(walletAddress) as Address
    );
    const settled = await withSystem("settlement.payout_sum", (tx) =>
      tx.payment.findMany({
        where: {
          deploymentId,
          payeeAddress: walletAddress.toLowerCase(),
          status: "SETTLED",
        },
      })
    );
    const paid = settled.reduce((acc, p) => acc + BigInt(toMoneyString(p.amount)), 0n);
    return { claimableWei: claimable.toString(), paidOutWei: paid.toString() };
  }
}
