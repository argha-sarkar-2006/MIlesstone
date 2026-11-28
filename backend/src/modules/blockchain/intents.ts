import {
  encodeFunctionData,
  getAddress,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import type { ChainAction } from "@prisma/client";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { toDecimal, toMoneyString } from "../../shared/money";
import { addSeconds } from "../../shared/time";
import { disputeResolverAbi } from "../../generated/disputeResolver";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";
import { record as auditRecord } from "../audit";
import { getPublicClient } from "./clients";
import { deploymentAddresses, getDeploymentOrThrow, resolverAddress } from "./deployments";
import { extractContractErrorName, mapContractErrorToApiCode } from "./errors";
import { readEscrowSnapshot } from "./reads";

export type PreparedTxResponse = {
  intentId: string;
  action: ChainAction;
  tx: {
    chainId: number;
    to: Address;
    data: Hex;
    value: string;
  };
  call: {
    functionName: string;
    args: unknown[];
  };
  expectedFrom: Address;
  gasEstimate: string;
  chainDeadlineUnix: number | null;
  expiresAt: string;
  isTestnet: boolean;
};

export async function prepareUserTx(
  ctx: Ctx,
  tx: Tx,
  params: {
    deploymentId: string;
    escrowId?: string | null;
    milestoneId?: string | null;
    disputeId?: string | null;
    walletAddress: Address;
    action: ChainAction;
    functionName:
      | "createEscrow"
      | "accept"
      | "cancel"
      | "submitProof"
      | "approve"
      | "reject"
      | "proposeOffer"
      | "acceptOffer"
      | "claimRefund"
      | "withdraw";
    args: unknown[];
    valueWei?: bigint;
    chainDeadlineUnix?: number | null;
    skipPauseCheck?: boolean;
  }
): Promise<PreparedTxResponse> {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "Only authenticated users can prepare wallet transactions");
  }
  const dep = await getDeploymentOrThrow(tx, params.deploymentId);
  const from = getAddress(params.walletAddress);
  // Tier 1 negotiation lives on the DisputeResolver; every other user call targets the vault.
  const onResolver = params.functionName === "proposeOffer" || params.functionName === "acceptOffer";
  const to = onResolver ? resolverAddress(dep) : getAddress(dep.address as Address);
  const abi: Abi = onResolver ? disputeResolverAbi : milestoneEscrowAbi;
  const value = params.valueWei ?? 0n;

  if (!params.skipPauseCheck && params.action !== "WITHDRAW") {
    const paused = await getPublicClient().readContract({
      address: to,
      abi,
      functionName: "paused",
    });
    if (paused) {
      throw new ApiError(
        "CONTRACT_PAUSED",
        onResolver ? "Dispute resolver contract is currently paused" : "Escrow contract is currently paused"
      );
    }
  }

  const existing = await tx.chainIntent.findMany({
    where: {
      userId: ctx.actor.userId,
      escrowId: params.escrowId ?? null,
      milestoneId: params.milestoneId ?? null,
      action: params.action,
      status: { in: ["PREPARED", "SUBMITTED"] },
    },
  });
  if (existing.some((i) => i.status === "SUBMITTED")) {
    throw new ApiError("TX_PENDING", "A transaction for this action is already submitted");
  }
  if (existing.length > 0) {
    await tx.chainIntent.updateMany({
      where: { id: { in: existing.map((e) => e.id) } },
      data: { status: "SUPERSEDED" },
    });
  }

  const data = encodeFunctionData({
    abi,
    functionName: params.functionName as never,
    args: params.args as never,
  });

  let gasEstimate = 150_000n;
  try {
    await getPublicClient().simulateContract({
      account: from,
      address: to,
      abi,
      functionName: params.functionName as never,
      args: params.args as never,
      value,
    });
    gasEstimate = await getPublicClient().estimateContractGas({
      account: from,
      address: to,
      abi,
      functionName: params.functionName as never,
      args: params.args as never,
      value,
    });
  } catch (err) {
    const errName = extractContractErrorName(err);
    const code = mapContractErrorToApiCode(errName);
    throw new ApiError(code, `On-chain simulation reverted${errName ? `: ${errName}` : ""}`, {
      details: errName ? { chainError: errName } : undefined,
    });
  }

  const ttlSec = Number(process.env.CHAIN_INTENT_TTL_SECONDS ?? 900);
  const expiresAt = addSeconds(new Date(), ttlSec);
  const serializableArgs = JSON.parse(
    JSON.stringify(params.args, (_k, v) => (typeof v === "bigint" ? v.toString() : v))
  );

  const intent = await tx.chainIntent.create({
    data: {
      userId: ctx.actor.userId,
      walletAddress: from.toLowerCase(),
      deploymentId: dep.id,
      escrowId: params.escrowId ?? null,
      milestoneId: params.milestoneId ?? null,
      disputeId: params.disputeId ?? null,
      action: params.action,
      args: serializableArgs,
      toAddress: to.toLowerCase(),
      data,
      value: toDecimal(value),
      status: "PREPARED",
      requestId: ctx.requestId,
      expiresAt,
    },
  });

  await auditRecord(
    tx,
    {
      action: `chain_intent.prepared.${params.action.toLowerCase()}`,
      entityType: "chain_intent",
      entityId: intent.id,
      toState: "PREPARED",
      metadata: {
        ...(params.escrowId ? { escrowId: params.escrowId } : {}),
        action: params.action,
      },
    },
    ctx
  );

  return {
    intentId: intent.id,
    action: params.action,
    tx: {
      chainId: dep.chainId,
      to,
      data,
      value: value.toString(),
    },
    call: {
      functionName: params.functionName,
      args: serializableArgs,
    },
    expectedFrom: from,
    gasEstimate: gasEstimate.toString(),
    chainDeadlineUnix: params.chainDeadlineUnix ?? null,
    expiresAt: expiresAt.toISOString(),
    isTestnet: dep.chainId !== 1,
  };
}

export async function submitUserTx(ctx: Ctx, tx: Tx, intentId: string, txHash: Hex) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const intent = await tx.chainIntent.findUnique({
    where: { id: intentId },
    include: { deployment: true },
  });
  if (!intent || intent.userId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Chain intent not found");
  }
  if (intent.status === "CONFIRMED") {
    return intent;
  }
  if (intent.status === "SUBMITTED" && intent.txHash?.toLowerCase() === txHash.toLowerCase()) {
    return intent;
  }
  if (intent.status !== "PREPARED" && intent.status !== "SUBMITTED") {
    throw new ApiError("INVALID_STATE", `Intent cannot be submitted from status ${intent.status}`);
  }

  // The prepared `to` must be one of the deployment's contracts (vault, resolver or registry).
  const allowedTo = new Set(deploymentAddresses(intent.deployment).map((a) => a.toLowerCase()));
  if (!allowedTo.has(intent.toAddress.toLowerCase())) {
    throw new ApiError("TX_MISMATCH", "Prepared intent does not target a contract of its deployment");
  }

  const client = getPublicClient();
  let chainTx: Awaited<ReturnType<typeof client.getTransaction>> | null = null;
  for (let i = 0; i < 3; i++) {
    try {
      chainTx = await client.getTransaction({ hash: txHash });
      break;
    } catch {
      if (i < 2) await new Promise((r) => setTimeout(r, 400));
    }
  }

  if (chainTx) {
    const matchesFrom = chainTx.from.toLowerCase() === intent.walletAddress.toLowerCase();
    const chainTo = (chainTx.to ?? "").toLowerCase();
    const matchesTo = allowedTo.has(chainTo) && chainTo === intent.toAddress.toLowerCase();
    const matchesInput = chainTx.input.toLowerCase() === intent.data.toLowerCase();
    const matchesValue = chainTx.value === BigInt(toMoneyString(intent.value));
    const matchesChain =
      chainTx.chainId === undefined || chainTx.chainId === intent.deployment.chainId;

    if (!matchesFrom || !matchesTo || !matchesInput || !matchesValue || !matchesChain) {
      throw new ApiError("TX_MISMATCH", "Submitted transaction does not match prepared intent");
    }
  }

  const replaced =
    intent.txHash && intent.txHash.toLowerCase() !== txHash.toLowerCase()
      ? [...intent.replacedTxHashes, intent.txHash]
      : intent.replacedTxHashes;

  return tx.chainIntent.update({
    where: { id: intent.id },
    data: {
      status: "SUBMITTED",
      txHash: txHash.toLowerCase(),
      replacedTxHashes: replaced,
    },
  });
}

export async function abandonUserTx(ctx: Ctx, tx: Tx, intentId: string) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const intent = await tx.chainIntent.findUnique({ where: { id: intentId } });
  if (!intent || intent.userId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Chain intent not found");
  }
  if (intent.status !== "PREPARED") {
    throw new ApiError("INVALID_STATE", "Only PREPARED intents can be abandoned");
  }
  return tx.chainIntent.update({
    where: { id: intent.id },
    data: { status: "ABANDONED" },
  });
}

export async function getIntentStatus(ctx: Ctx, tx: Tx, intentId: string) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const intent = await tx.chainIntent.findUnique({
    where: { id: intentId },
    include: { deployment: true },
  });
  if (!intent || intent.userId !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Chain intent not found");
  }

  const requiredConfirmations = Number(process.env.CHAIN_CONFIRMATIONS ?? 0);
  let confirmations = 0;
  let failureCode = intent.failureCode;
  let status = intent.status;

  if (intent.txHash && intent.status === "SUBMITTED") {
    try {
      const client = getPublicClient();
      const [receipt, head] = await Promise.all([
        client.getTransactionReceipt({ hash: intent.txHash as Hex }).catch(() => null),
        client.getBlockNumber(),
      ]);
      if (receipt) {
        confirmations = Math.max(0, Number(head - receipt.blockNumber));
        if (receipt.status === "reverted") {
          status = "REVERTED";
          failureCode = failureCode ?? "EXECUTION_REVERTED";
          await tx.chainIntent.update({
            where: { id: intent.id },
            data: { status: "REVERTED", failureCode },
          });
        }
      }
    } catch {
      // keep stored state
    }
  }

  const explorerBase =
    intent.deployment.chainId === 11155111 ? "https://sepolia.etherscan.io/tx/" : null;

  return {
    intentId: intent.id,
    action: intent.action,
    status,
    txHash: intent.txHash,
    confirmations,
    requiredConfirmations,
    failureCode,
    explorerUrl: explorerBase && intent.txHash ? `${explorerBase}${intent.txHash}` : null,
  };
}

export { readEscrowSnapshot };
