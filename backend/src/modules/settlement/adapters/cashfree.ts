import type {
  LedgerAccount,
  PaymentStatus,
  Prisma,
  SettlementInstruction,
} from "@prisma/client";
import { withSystem, type Tx } from "../../../shared/db/context";
import { ApiError } from "../../../shared/http/errors";
import { toBigIntAmount, toDecimal, toMoneyString } from "../../../shared/money";
import { CashfreeClient } from "./cashfree-client";
import type { SettlementAdapter } from "./index";

/**
 * Records an append-only balanced double-entry ledger pair for a Cashfree provider event.
 */
export async function postProviderLedger(
  tx: Tx,
  params: {
    escrowId: string;
    milestoneId?: string | null;
    paymentId?: string | null;
    journalKey: string;
    debitAccount: LedgerAccount;
    creditAccount: LedgerAccount;
    amountPaise: bigint;
    memo: string;
  }
): Promise<void> {
  if (params.amountPaise <= 0n) return;
  const amount = toDecimal(params.amountPaise);
  const rows = [
    { account: params.debitAccount, direction: "DEBIT" as const },
    { account: params.creditAccount, direction: "CREDIT" as const },
  ];
  for (const r of rows) {
    await tx.ledgerEntry.upsert({
      where: {
        journalKey_account_direction: {
          journalKey: params.journalKey,
          account: r.account,
          direction: r.direction,
        },
      },
      create: {
        deploymentId: null,
        escrowId: params.escrowId,
        milestoneId: params.milestoneId ?? null,
        paymentId: params.paymentId ?? null,
        journalKey: params.journalKey,
        account: r.account,
        direction: r.direction,
        amount,
        currency: "INR",
        rail: "PROVIDER_INR",
        source: "PROVIDER_EVENT",
        memo: params.memo,
      },
      update: {},
    });
  }
}

export function mapCashfreeTransferStatus(status?: string): PaymentStatus {
  const s = (status ?? "").toUpperCase();
  if (s === "SUCCESS" || s === "COMPLETED") return "SETTLED";
  if (s === "FAILED" || s === "REJECTED") return "FAILED";
  if (s === "REVERSED") return "FAILED";
  return "CREDITED";
}

export function mapCashfreeRefundStatus(status?: string): PaymentStatus {
  const s = (status ?? "").toUpperCase();
  if (s === "SUCCESS" || s === "PROCESSED") return "REFUNDED";
  if (s === "CANCELLED" || s === "FAILED") return "FAILED";
  return "REFUND_PENDING";
}

/**
 * SettlementAdapter backed by Cashfree Payment Gateway (refunds) and Payouts V2 (releases).
 */
export class CashfreeSandboxAdapter implements SettlementAdapter {
  readonly rail = "PROVIDER_INR" as const;

  get isRealMoney(): boolean {
    return process.env.CASHFREE_ENV === "production";
  }

  private createClient(): CashfreeClient {
    return new CashfreeClient();
  }

  async precheck(instr: SettlementInstruction) {
    const client = this.createClient();
    if (!client.isPayoutConfigured() && toBigIntAmount(instr.freelancerAmount) > 0n) {
      return { ok: false as const, code: "CASHFREE_PAYOUT_NOT_CONFIGURED" };
    }
    if (!client.isPgConfigured() && toBigIntAmount(instr.clientAmount) > 0n) {
      return { ok: false as const, code: "CASHFREE_PG_NOT_CONFIGURED" };
    }

    return withSystem("cashfree.precheck", async (tx) => {
      const escrow = await tx.escrow.findUnique({
        where: { id: instr.escrowId },
        include: {
          participants: true,
          payments: { where: { kind: "FUNDING" } },
        },
      });
      if (!escrow || escrow.rail !== "PROVIDER_INR") {
        return { ok: false as const, code: "INVALID_RAIL" };
      }
      if (!escrow.providerEscrowRef) {
        return { ok: false as const, code: "MISSING_PROVIDER_ORDER" };
      }
      const funded = escrow.payments.some((p) => p.status === "FUNDED");
      if (!funded) {
        return { ok: false as const, code: "ESCROW_NOT_FUNDED" };
      }

      const flAmt = toBigIntAmount(instr.freelancerAmount);
      const clAmt = toBigIntAmount(instr.clientAmount);
      const frozen = toBigIntAmount(instr.frozenAmount);
      if (flAmt + clAmt !== frozen) {
        return { ok: false as const, code: "ALLOCATION_MISMATCH" };
      }

      if (flAmt > 0n) {
        const flParticipant = escrow.participants.find((p) => p.role === "FREELANCER");
        if (!flParticipant) {
          return { ok: false as const, code: "FREELANCER_NOT_BOUND" };
        }
        const ben = await tx.providerBeneficiary.findUnique({
          where: { userId: flParticipant.userId },
        });
        const benId = flParticipant.payoutBeneficiaryId ?? ben?.cashfreeBeneficiaryId;
        if (!benId) {
          return {
            ok: false as const,
            code: "BENEFICIARY_REQUIRED",
            detail: "Freelancer must register a bank account or UPI beneficiary before INR payout",
          };
        }
      }

      return { ok: true as const };
    });
  }

  async execute(instr: SettlementInstruction) {
    const client = this.createClient();
    const flAmount = toBigIntAmount(instr.freelancerAmount);
    const clAmount = toBigIntAmount(instr.clientAmount);

    const prep = await withSystem("cashfree.exec_prep", async (tx) => {
      const escrow = await tx.escrow.findUnique({
        where: { id: instr.escrowId },
        include: {
          participants: true,
          payments: { where: { settlementInstructionId: instr.id } },
        },
      });
      if (!escrow || !escrow.providerEscrowRef) {
        throw new ApiError("INVALID_STATE", "Escrow missing Cashfree order reference");
      }
      const flParticipant = escrow.participants.find((p) => p.role === "FREELANCER");
      const clParticipant = escrow.participants.find((p) => p.role === "CLIENT");
      const flBen = flParticipant
        ? await tx.providerBeneficiary.findUnique({ where: { userId: flParticipant.userId } })
        : null;
      const beneficiaryId = flParticipant?.payoutBeneficiaryId ?? flBen?.cashfreeBeneficiaryId ?? null;
      return {
        escrow,
        flUserId: flParticipant?.userId ?? null,
        clUserId: clParticipant?.userId ?? null,
        beneficiaryId,
        existingPayments: escrow.payments,
      };
    });

    const refs: string[] = [];
    let transferRes: Awaited<ReturnType<CashfreeClient["createTransfer"]>> | null = null;
    let refundRes: Awaited<ReturnType<CashfreeClient["createRefund"]>> | null = null;

    if (flAmount > 0n) {
      const existingRelease = prep.existingPayments.find((p) => p.kind === "RELEASE");
      if (existingRelease?.providerPaymentId) {
        refs.push(existingRelease.providerPaymentId);
      } else {
        if (!prep.beneficiaryId) {
          throw new ApiError(
            "VALIDATION_FAILED",
            "Freelancer must register a Cashfree Payout beneficiary (bank account or UPI) first"
          );
        }
        const transferId = `ml_rel_${instr.id.replace(/-/g, "").slice(0, 24)}`;
        transferRes = await client.createTransfer({
          transferId,
          beneficiaryId: prep.beneficiaryId,
          amountPaise: flAmount,
          remarks: `MilestoneLock release ${instr.milestoneId.slice(0, 8)}`,
        });
        refs.push(transferRes.cf_transfer_id ?? transferRes.transfer_id);
      }
    }

    if (clAmount > 0n) {
      const existingRefund = prep.existingPayments.find((p) => p.kind === "REFUND");
      if (existingRefund?.providerPaymentId) {
        refs.push(existingRefund.providerPaymentId);
      } else {
        const refundId = `ml_ref_${instr.id.replace(/-/g, "").slice(0, 24)}`;
        refundRes = await client.createRefund(prep.escrow.providerEscrowRef!, {
          refundId,
          amountPaise: clAmount,
          note: `MilestoneLock refund ${instr.milestoneId.slice(0, 8)}`,
        });
        refs.push(refundRes.cf_refund_id || refundRes.refund_id);
      }
    }

    await withSystem("cashfree.exec_commit", async (tx) => {
      const now = new Date();
      if (transferRes && flAmount > 0n) {
        const status = mapCashfreeTransferStatus(transferRes.status);
        const payment = await tx.payment.create({
          data: {
            deploymentId: null,
            escrowId: instr.escrowId,
            milestoneId: instr.milestoneId,
            settlementInstructionId: instr.id,
            kind: "RELEASE",
            rail: "PROVIDER_INR",
            currency: "INR",
            isTestnet: prep.escrow.isTestnet,
            amount: toDecimal(flAmount),
            status,
            payeeUserId: prep.flUserId,
            providerPaymentId: transferRes.transfer_id,
            providerMetadata: transferRes as unknown as Prisma.InputJsonValue,
            creditedAt: now,
            ...(status === "SETTLED" ? { settledAt: now } : {}),
          },
        });
        await postProviderLedger(tx, {
          escrowId: instr.escrowId,
          milestoneId: instr.milestoneId,
          paymentId: payment.id,
          journalKey: `cf_transfer:${transferRes.transfer_id}`,
          debitAccount: "ESCROW_LOCKED",
          creditAccount: "FREELANCER_EXTERNAL",
          amountPaise: flAmount,
          memo: `Cashfree Payout ${transferRes.transfer_id} (${transferRes.status})`,
        });
      }

      if (refundRes && clAmount > 0n) {
        const status = mapCashfreeRefundStatus(refundRes.refund_status);
        const payment = await tx.payment.create({
          data: {
            deploymentId: null,
            escrowId: instr.escrowId,
            milestoneId: instr.milestoneId,
            settlementInstructionId: instr.id,
            kind: "REFUND",
            rail: "PROVIDER_INR",
            currency: "INR",
            isTestnet: prep.escrow.isTestnet,
            amount: toDecimal(clAmount),
            status,
            payeeUserId: prep.clUserId,
            providerPaymentId: refundRes.refund_id,
            providerMetadata: refundRes as unknown as Prisma.InputJsonValue,
            ...(status === "REFUNDED" ? { refundedAt: now } : {}),
          },
        });
        await postProviderLedger(tx, {
          escrowId: instr.escrowId,
          milestoneId: instr.milestoneId,
          paymentId: payment.id,
          journalKey: `cf_refund:${refundRes.refund_id}`,
          debitAccount: "ESCROW_LOCKED",
          creditAccount: "CLIENT_EXTERNAL",
          amountPaise: clAmount,
          memo: `Cashfree PG Refund ${refundRes.refund_id} (${refundRes.refund_status})`,
        });
      }

      await tx.settlementInstruction.update({
        where: { id: instr.id },
        data: { status: "CONFIRMED", confirmedAt: now },
      });
    });

    return { settlementRef: refs.join(",") || instr.id };
  }

  async reconcile(instr: SettlementInstruction) {
    const client = this.createClient();
    const payments = await withSystem("cashfree.reconcile_load", (tx) =>
      tx.payment.findMany({
        where: { settlementInstructionId: instr.id },
        include: { escrow: true },
      })
    );
    const diffs: string[] = [];
    if (instr.status !== "CONFIRMED") diffs.push(`instruction.status=${instr.status}`);
    for (const p of payments) {
      if (!p.providerPaymentId) {
        diffs.push(`payment ${p.id} missing providerPaymentId`);
        continue;
      }
      if (p.kind === "RELEASE" && client.isPayoutConfigured()) {
        const tr = await client.getTransfer(p.providerPaymentId).catch(() => null);
        if (!tr) diffs.push(`transfer ${p.providerPaymentId} not found on Cashfree`);
      } else if (p.kind === "REFUND" && p.escrow.providerEscrowRef && client.isPgConfigured()) {
        const rf = await client.getRefund(p.escrow.providerEscrowRef, p.providerPaymentId).catch(() => null);
        if (!rf) diffs.push(`refund ${p.providerPaymentId} not found on Cashfree`);
      }
    }
    return { matched: diffs.length === 0, diffs };
  }

  async payoutStatus(a: { escrowId?: string; userId?: string }) {
    const payments = await withSystem("cashfree.payout_status", (tx) =>
      tx.payment.findMany({
        where: {
          rail: "PROVIDER_INR",
          ...(a.escrowId ? { escrowId: a.escrowId } : {}),
          ...(a.userId ? { payeeUserId: a.userId } : {}),
          kind: { in: ["RELEASE", "REFUND"] },
        },
      })
    );
    let pending = 0n;
    let settled = 0n;
    for (const p of payments) {
      const amt = BigInt(toMoneyString(p.amount));
      if (p.status === "SETTLED" || p.status === "REFUNDED") settled += amt;
      else if (p.status === "CREDITED" || p.status === "REFUND_PENDING") pending += amt;
    }
    return { claimableWei: pending.toString(), paidOutWei: settled.toString() };
  }
}
