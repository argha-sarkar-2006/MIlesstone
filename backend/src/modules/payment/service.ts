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
  const payments = walletAddrs.length
    ? await tx.payment.findMany({
        where: {
          payeeAddress: { in: walletAddrs },
          kind: { in: ["RELEASE", "REFUND"] },
        },
        include: { escrow: { select: { id: true, title: true } } },
        orderBy: { createdAt: "desc" },
      })
    : [];

  return {
    balances,
    payments: payments.map((p) => ({
      id: p.id,
      escrowId: p.escrowId,
      escrowTitle: p.escrow.title,
      kind: p.kind,
      status: p.status,
      statusLabel:
        p.status === "CREDITED"
          ? "Available to withdraw (Sepolia test ETH)"
          : p.status === "SETTLED"
          ? "Paid out"
          : p.status,
      amountWei: toMoneyString(p.amount),
      rail: p.rail,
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
    isTestnet: p.isTestnet,
    payerAddress: p.payerAddress ? getAddress(p.payerAddress) : null,
    payeeAddress: p.payeeAddress ? getAddress(p.payeeAddress) : null,
    creditedAt: p.creditedAt?.toISOString() ?? null,
    settledAt: p.settledAt?.toISOString() ?? null,
  }));
}
