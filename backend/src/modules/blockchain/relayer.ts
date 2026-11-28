import { encodeFunctionData, getAddress, keccak256, toBytes, type Abi, type Address, type Hex } from "viem";
import type { ChainTxPurpose, ContractDeployment, RelayerRole } from "@prisma/client";
import { withSystem } from "../../shared/db/context";
import { logger } from "../../shared/logger";
import { toDecimal, toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { disputeResolverAbi } from "../../generated/disputeResolver";
import { evidenceRegistryAbi } from "../../generated/evidenceRegistry";
import { milestoneEscrowAbi } from "../../generated/milestoneEscrow";
import { getPublicClient, getRelayerClients } from "./clients";
import { isDr1Deployment, registryAddress, resolverAddress, vaultAddress } from "./deployments";
import { classifyRelayRevert, extractContractErrorName } from "./errors";
import {
  DisputeTierOn,
  EscrowStatusOn,
  MilestoneStatusOn,
  readEscrowSnapshot,
  readResolverPaused,
} from "./reads";

export type RelayJobInput = {
  idempotencyKey: string;
  deploymentId: string;
  purpose: ChainTxPurpose;
  functionName: "autoRelease" | "claimRefund" | "recordAIReview" | "resolveDispute" | "anchorEvidence";
  args: unknown[];
  escrowId?: string | null;
  milestoneIndex?: number | null;
  settlementInstructionId?: string | null;
  outboxEventId?: string | null;
  expectedDeadlineUnix?: bigint | null;
};

/**
 * Contract a relayed call targets in the split deployment:
 * anchorEvidence -> EvidenceRegistry; recordAIReview / resolveDispute -> DisputeResolver;
 * autoRelease / claimRefund -> vault. Returns null if the needed contract is not registered.
 */
function relayTarget(
  dep: ContractDeployment,
  functionName: RelayJobInput["functionName"]
): { address: Address; abi: Abi } | null {
  if (functionName === "anchorEvidence") {
    return dep.evidenceRegistryAddress ? { address: registryAddress(dep), abi: evidenceRegistryAbi } : null;
  }
  if (functionName === "recordAIReview" || functionName === "resolveDispute") {
    return dep.disputeResolverAddress ? { address: resolverAddress(dep), abi: disputeResolverAbi } : null;
  }
  return { address: vaultAddress(dep), abi: milestoneEscrowAbi };
}

export async function executeRelayJob(input: RelayJobInput): Promise<{ status: string; txHash?: string }> {
  const relayerRole: RelayerRole =
    input.purpose === "ANCHOR_EVIDENCE" ? "EVIDENCE_ANCHOR" : "AUTOMATION";
  const relayerClient = getRelayerClients()[relayerRole];
  const fromAddress = getAddress(relayerClient.account!.address);

  const dep = await withSystem("relayer.dep", (tx) =>
    tx.contractDeployment.findUnique({ where: { id: input.deploymentId } })
  );
  if (!dep) throw new Error(`Deployment ${input.deploymentId} not found`);

  const target = relayTarget(dep, input.functionName);
  if (!target) {
    // Legacy single-contract deployment: no registry/resolver registered for this call.
    logger.warn(
      { deploymentId: dep.id, functionName: input.functionName },
      "relayer.targetMissing contract not registered for deployment"
    );
    return { status: "FEATURE_DISABLED" };
  }

  const data = encodeFunctionData({
    abi: target.abi,
    functionName: input.functionName as never,
    args: input.args as never,
  });

  const existing = await withSystem("relayer.load_or_create", async (tx) => {
    const found = await tx.chainTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (found) return found;
    return tx.chainTransaction.create({
      data: {
        deploymentId: dep.id,
        chainId: dep.chainId,
        purpose: input.purpose,
        fromAddress: fromAddress.toLowerCase(),
        toAddress: target.address.toLowerCase(),
        functionName: input.functionName,
        args: JSON.parse(JSON.stringify(input.args, (_k, v) => (typeof v === "bigint" ? v.toString() : v))),
        data,
        dataHash: keccak256(toBytes(data)),
        idempotencyKey: input.idempotencyKey,
        outboxEventId: input.outboxEventId ?? null,
        escrowId: input.escrowId ?? null,
        milestoneIndex: input.milestoneIndex ?? null,
        settlementInstructionId: input.settlementInstructionId ?? null,
        status: "QUEUED",
      },
    });
  });

  if (["CONFIRMED", "STATE_MISMATCH", "BLOCKED_CONTRACT", "FAILED", "SENT", "MINED"].includes(existing.status)) {
    return { status: existing.status, txHash: existing.txHash ?? undefined };
  }

  if (
    isDr1Deployment(dep) &&
    (input.purpose === "RECORD_AI_REVIEW" ||
      (input.purpose === "AUTO_RELEASE" && input.args[1] === false))
  ) {
    await withSystem("relayer.dr1", async (tx) => {
      await tx.chainTransaction.update({
        where: { id: existing.id },
        data: { status: "STATE_MISMATCH", lastError: "DR-1" },
      });
    });
    logger.warn({ id: existing.id, purpose: input.purpose }, "dr1.blocked suppressed relay job");
    return { status: "STATE_MISMATCH" };
  }

  if (input.escrowId) {
    const escrow = await withSystem("relayer.escrow", (tx) =>
      tx.escrow.findUnique({ where: { id: input.escrowId! } })
    );
    if (escrow?.onChainEscrowId !== null && escrow?.onChainEscrowId !== undefined) {
      const snap = await readEscrowSnapshot(dep, BigInt(toMoneyString(escrow.onChainEscrowId)));

      // The vault pause does not block EvidenceRegistry.anchorEvidence (checked on the registry below).
      if (snap.paused && input.purpose !== "ANCHOR_EVIDENCE") {
        throw new Error("EnforcedPause: contract is paused");
      }

      if (input.purpose === "AUTO_RELEASE") {
        const ms = snap.milestones[snap.escrow.current];
        if (
          snap.escrow.status !== EscrowStatusOn.Active ||
          ms.status !== MilestoneStatusOn.Submitted ||
          (input.milestoneIndex !== null && input.milestoneIndex !== undefined && snap.escrow.current !== input.milestoneIndex)
        ) {
          await withSystem("relayer.mismatch", (tx) =>
            tx.chainTransaction.update({
              where: { id: existing.id },
              data: { status: "STATE_MISMATCH", lastError: "Chain milestone already moved" },
            })
          );
          return { status: "STATE_MISMATCH" };
        }
        if (snap.blockTimestamp <= ms.reviewDeadline) {
          throw new Error("DeadlineNotPassed: review window still open");
        }
      }

      if (input.purpose === "CLAIM_REFUND") {
        const ms = snap.milestones[snap.escrow.current];
        if (snap.escrow.status !== EscrowStatusOn.Active || ms.status !== MilestoneStatusOn.Pending) {
          await withSystem("relayer.mismatch", (tx) =>
            tx.chainTransaction.update({
              where: { id: existing.id },
              data: { status: "STATE_MISMATCH", lastError: "Chain milestone not pending" },
            })
          );
          return { status: "STATE_MISMATCH" };
        }
      }

      if (input.purpose === "RECORD_AI_REVIEW") {
        if (
          snap.escrow.status !== EscrowStatusOn.Active ||
          snap.dispute?.tier !== DisputeTierOn.Negotiation
        ) {
          await withSystem("relayer.mismatch", (tx) =>
            tx.chainTransaction.update({
              where: { id: existing.id },
              data: { status: "STATE_MISMATCH", lastError: "Not in Negotiation tier" },
            })
          );
          return { status: "STATE_MISMATCH" };
        }
      }

      if (input.purpose === "RESOLVE_DISPUTE") {
        // snap.dispute is read from the DisputeResolver for the vault's current milestone.
        if (
          snap.escrow.status !== EscrowStatusOn.Active ||
          snap.dispute?.tier !== DisputeTierOn.Arbitration ||
          (input.milestoneIndex !== null && input.milestoneIndex !== undefined && snap.escrow.current !== input.milestoneIndex)
        ) {
          await withSystem("relayer.mismatch", (tx) =>
            tx.chainTransaction.update({
              where: { id: existing.id },
              data: { status: "STATE_MISMATCH", lastError: "Not in Arbitration tier" },
            })
          );
          return { status: "STATE_MISMATCH" };
        }
      }
    }
  }

  const publicClient = getPublicClient();
  const contractAddr = target.address;

  if (input.purpose === "ANCHOR_EVIDENCE") {
    const registryPaused = await publicClient.readContract({
      address: contractAddr,
      abi: evidenceRegistryAbi,
      functionName: "paused",
    });
    if (registryPaused) {
      throw new Error("EnforcedPause: evidence registry is paused");
    }
  }

  if (input.purpose === "RECORD_AI_REVIEW" || input.purpose === "RESOLVE_DISPUTE") {
    // recordAIReview / resolveDispute are whenNotPaused on the DisputeResolver itself.
    if (await readResolverPaused(contractAddr)) {
      throw new Error("EnforcedPause: dispute resolver is paused");
    }
  }

  let gasEstimate: bigint;
  try {
    await publicClient.simulateContract({
      account: fromAddress,
      address: contractAddr,
      abi: target.abi,
      functionName: input.functionName as never,
      args: input.args as never,
    });
    gasEstimate = await publicClient.estimateContractGas({
      account: fromAddress,
      address: contractAddr,
      abi: target.abi,
      functionName: input.functionName as never,
      args: input.args as never,
    });
  } catch (err) {
    const errName = extractContractErrorName(err);
    const cls = classifyRelayRevert(errName);
    await withSystem("relayer.sim_revert", async (tx) => {
      if (cls === "benign_race") {
        await tx.chainTransaction.update({
          where: { id: existing.id },
          data: { status: "STATE_MISMATCH", revertError: errName },
        });
      } else if (cls === "contract_defect") {
        await tx.chainTransaction.update({
          where: { id: existing.id },
          data: { status: "BLOCKED_CONTRACT", revertError: errName },
        });
        if (input.settlementInstructionId) {
          await tx.settlementInstruction.update({
            where: { id: input.settlementInstructionId },
            data: { status: "BLOCKED_CONTRACT", blockedAt: new Date(), failureReason: errName },
          });
        }
      } else if (cls === "config" || cls === "expired" || cls === "invalid_instruction") {
        await tx.chainTransaction.update({
          where: { id: existing.id },
          data: { status: "FAILED", revertError: errName, lastError: String(err) },
        });
      }
    });
    if (cls === "too_early" || cls === "paused" || cls === "unknown") {
      throw err;
    }
    return { status: cls };
  }

  const nonce = await withSystem("relayer.nonce", async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; next_nonce: number }[]>`
      SELECT id, next_nonce FROM relayer_account
       WHERE chain_id = ${dep.chainId} AND role = ${relayerRole}::"RelayerRole"
       FOR UPDATE
    `;
    const pendingNonce = await publicClient.getTransactionCount({
      address: fromAddress,
      blockTag: "pending",
    });
    const nextDb = rows[0]?.next_nonce ?? 0;
    const chosen = Math.max(nextDb, pendingNonce);
    if (rows[0]) {
      await tx.$executeRaw`UPDATE relayer_account SET next_nonce = ${chosen + 1} WHERE id = ${rows[0].id}::uuid`;
    } else {
      await tx.relayerAccount.create({
        data: {
          chainId: dep.chainId,
          role: relayerRole,
          address: fromAddress.toLowerCase(),
          nextNonce: chosen + 1,
        },
      });
    }
    return chosen;
  });

  const fees = await publicClient.estimateFeesPerGas().catch(() => null);
  const gas = (gasEstimate * 12n) / 10n;

  const txHash = await relayerClient.writeContract({
    account: relayerClient.account!,
    chain: relayerClient.chain,
    address: contractAddr,
    abi: target.abi,
    functionName: input.functionName as never,
    args: input.args as never,
    nonce,
    gas,
    ...(fees?.maxFeePerGas ? { maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas } : {}),
  });

  await withSystem("relayer.sent", async (tx) => {
    await tx.chainTransaction.update({
      where: { id: existing.id },
      data: {
        status: "SENT",
        nonce,
        txHash: txHash.toLowerCase(),
        txHashes: [...existing.txHashes, txHash.toLowerCase()],
        attempts: { increment: 1 },
        simulatedAt: new Date(),
        sentAt: new Date(),
      },
    });
    if (input.settlementInstructionId) {
      await tx.settlementInstruction.update({
        where: { id: input.settlementInstructionId },
        data: { status: "SUBMITTED", submittedAt: new Date() },
      });
    }
    await enqueue(
      tx,
      {
        aggregateType: "chain_tx",
        aggregateId: existing.id,
        eventType: "tx.monitor",
        queue: input.purpose === "ANCHOR_EVIDENCE" ? QUEUES.CHAIN_RELAY_EVIDENCE : QUEUES.CHAIN_RELAY_AUTOMATION,
        jobName: JOB_NAMES.TX_MONITOR,
        dedupeKey: DedupeKeys.txMonitor(existing.id, 1),
        payload: { chainTxId: existing.id, attempt: 1 },
        availableAt: new Date(Date.now() + 15_000),
      },
      { requestId: `relay_${existing.id}`, actorType: "SYSTEM", actorId: `SYSTEM:relayer` }
    );
  });

  return { status: "SENT", txHash };
}

export async function monitorChainTx(chainTxId: string, attempt = 1) {
  const row = await withSystem("relayer.monitor_load", (tx) =>
    tx.chainTransaction.findUnique({ where: { id: chainTxId } })
  );
  if (!row || !row.txHash || ["CONFIRMED", "STATE_MISMATCH", "FAILED", "REVERTED"].includes(row.status)) {
    return;
  }

  const client = getPublicClient();
  const receipt = await client
    .getTransactionReceipt({ hash: row.txHash as Hex })
    .catch(() => null);

  if (!receipt) {
    const stuckAfterMs = Number(process.env.TX_STUCK_AFTER_SECONDS ?? 180) * 1000;
    if (row.sentAt && Date.now() - row.sentAt.getTime() > stuckAfterMs) {
      logger.error({ chainTxId: row.id, txHash: row.txHash }, "relayer.stuckTx alert");
    }
    return;
  }

  await withSystem("relayer.monitor_update", async (tx) => {
    if (receipt.status === "success") {
      await tx.chainTransaction.update({
        where: { id: row.id },
        data: {
          status: "MINED",
          minedAt: new Date(),
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          gasUsed: toDecimal(receipt.gasUsed),
          effectiveGasPrice: receipt.effectiveGasPrice ? toDecimal(receipt.effectiveGasPrice) : null,
        },
      });
    } else {
      await tx.chainTransaction.update({
        where: { id: row.id },
        data: {
          status: "REVERTED",
          blockNumber: receipt.blockNumber,
          blockHash: receipt.blockHash,
          lastError: `Reverted in block ${receipt.blockNumber} (attempt ${attempt})`,
        },
      });
    }
  });
}
