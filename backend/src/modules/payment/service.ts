import { getAddress, type Address } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { toMoneyString } from "../../shared/money";
import { listAllDeployments, prepareUserTx, readCredits } from "../blockchain";

export async function getMyPayouts(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const wallets = await tx.walletLink.findMany({ where: { userId: ctx.actor.userId } });
  const deployments = await listAllDeployments(tx);

  const balances = [];
  for (const w of wallets) {
    for (const dep of deployments) {
      const claimable = await readCredits(
        getAddress(dep.address) as Address,
        getAddress(w.address) as Address
      ).catch(() => 0n);
      balances.push({
        walletId: w.id,
        walletAddress: getAddress(w.address),
        deploymentId: dep.id,
        chainId: dep.chainId,
        contractAddress: getAddress(dep.address),
        claimableWei: claimable.toString(),
        isTestnet: dep.chainId !== 1,
      });
    }
  }

  const walletAddrs = wallets.map((w) => w.address.toLowerCase());
  const payments = await tx.payment.findMany({
    where: {
      kind: { in: ["RELEASE", "REFUND"] },
      OR: [
        ...(walletAddrs.length ? [{ payeeAddress: { in: walletAddrs } }] : []),
        { payeeUserId: ctx.actor.userId },
      ],
    },
    include: { escrow: { select: { id: true, title: true } } },
    orderBy: { createdAt: "desc" },
  });

  const beneficiary = await tx.providerBeneficiary.findUnique({
    where: { userId: ctx.actor.userId },
  });

  return {
    balances,
    beneficiary: beneficiary
      ? {
          id: beneficiary.id,
          cashfreeBeneficiaryId: beneficiary.cashfreeBeneficiaryId,
          beneficiaryName: beneficiary.beneficiaryName,
          accountLast4: beneficiary.accountLast4,
          ifsc: beneficiary.ifsc,
          vpa: beneficiary.vpa,
          status: beneficiary.status,
        }
      : null,
    payments: payments.map((p) => ({
      id: p.id,
      escrowId: p.escrowId,
      escrowTitle: p.escrow.title,
      kind: p.kind,
      status: p.status,
      statusLabel:
        p.rail === "PROVIDER_INR"
          ? p.status === "SETTLED"
            ? "Settled via Cashfree Payouts (INR Sandbox)"
            : p.status === "REFUNDED"
            ? "Refunded via Cashfree PG (INR Sandbox)"
            : `Cashfree INR (${p.status})`
          : p.status === "CREDITED"
          ? "Available to withdraw (Sepolia test ETH)"
          : p.status === "SETTLED"
          ? "Paid out"
          : p.status,
      amountWei: toMoneyString(p.amount),
      rail: p.rail,
      currency: p.currency,
      providerPaymentId: p.providerPaymentId,
      isTestnet: p.isTestnet,
      creditedAt: p.creditedAt?.toISOString() ?? null,
      settledAt: p.settledAt?.toISOString() ?? null,
    })),
  };
}

export async function prepareWithdraw(
  ctx: Ctx,
  tx: Tx,
  input: { walletId: string; deploymentId: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const wallet = await tx.walletLink.findUnique({ where: { id: input.walletId } });
  if (!wallet || wallet.userId !== ctx.actor.userId) {
    throw new ApiError("WALLET_MISMATCH", "Linked wallet not found");
  }
  return prepareUserTx(ctx, tx, {
    deploymentId: input.deploymentId,
    walletAddress: getAddress(wallet.address),
    action: "WITHDRAW",
    functionName: "withdraw",
    args: [],
    skipPauseCheck: true,
  });
}

export async function listEscrowPayments(ctx: Ctx, tx: Tx, escrowId: string) {
  void ctx;
  const rows = await tx.payment.findMany({
    where: { escrowId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((p) => ({
    id: p.id,
    kind: p.kind,
    status: p.status,
    amountWei: toMoneyString(p.amount),
    rail: p.rail,
    currency: p.currency,
    providerPaymentId: p.providerPaymentId,
    isTestnet: p.isTestnet,
    payerAddress: p.payerAddress ? getAddress(p.payerAddress) : null,
    payeeAddress: p.payeeAddress ? getAddress(p.payeeAddress) : null,
    creditedAt: p.creditedAt?.toISOString() ?? null,
    settledAt: p.settledAt?.toISOString() ?? null,
  }));
}
