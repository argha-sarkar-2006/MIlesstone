import { getAddress, keccak256, toBytes, type Address, type Hex } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { withSystem } from "../../shared/db/context";
import { logger } from "../../shared/logger";
import { enqueue } from "../../shared/outbox/enqueue";
import { QUEUES } from "../../shared/queue/names";
import { caseRegistryAbi } from "../../generated/caseRegistry";
import { getPublicClient, getRelayerClients } from "./clients";
import { extractContractErrorName } from "./errors";

/**
 * INR rail notarization. Escrows funded through Cashfree never move money on-chain, but their
 * evidence and dispute decisions are written to the CaseRegistry contract so they are tamper-evident:
 *   EVIDENCE_ANCHOR  anchorEvidence(caseId, milestone, attempt, merkleRoot, manifestHash)
 *   DISPUTE_OPEN     openDispute(caseId, milestone, frozenPaise, reasonHash)
 *   DISPUTE_RULING   recordRuling(caseId, milestone, freelancerPaise, clientPaise, rulingHash)
 *   PAYOUT_RECORD    recordPayout(caseId, milestone, payoutRefHash)
 * Writes are queued through the outbox (same transaction as the state change) and sent by the
 * worker's relayers; each one is a `case_chain_record` row with its tx hash.
 */
export const CASE_RECORD_JOB = "tx.caseRecord";

export type CaseRecordKind = "EVIDENCE_ANCHOR" | "DISPUTE_OPEN" | "DISPUTE_RULING" | "PAYOUT_RECORD";

export function caseRegistryAddress(): Address | null {
  const a = process.env.CASE_REGISTRY_ADDRESS;
  return a && /^0x[0-9a-fA-F]{40}$/.test(a) ? getAddress(a) : null;
}

/** Public case id for an off-chain escrow: keccak256 of its UUID. */
export function caseIdOf(escrowId: string): Hex {
  return keccak256(toBytes(escrowId));
}

/** Normalise a 32-byte hex value that may or may not carry the 0x prefix. */
export function asBytes32(v: string): Hex {
  const h = v.startsWith("0x") ? v : `0x${v}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(h)) throw new Error(`not a bytes32 value: ${v}`);
  return h as Hex;
}

/** keccak256 of an arbitrary string (reasons, rulings, provider references); zero hash when empty. */
export function hashText(text: string | null | undefined): Hex {
  return text ? keccak256(toBytes(text)) : (`0x${"0".repeat(64)}` as Hex);
}

type RecordInput = {
  kind: CaseRecordKind;
  escrowId: string;
  milestoneId?: string | null;
  disputeId?: string | null;
  milestoneIndex: number;
  /** Values for the contract call after (caseId, milestone); bigints as decimal strings. */
  args: Record<string, string | number>;
  dedupeKey: string;
};

/**
 * Record a pending CaseRegistry write and queue it. Call inside the (system-scoped, `withSystem`)
 * business transaction so the record and its job commit or roll back together.
 * No-op when the registry is not configured.
 */
export async function enqueueCaseRecord(tx: Tx, ctx: Ctx, input: RecordInput): Promise<void> {
  const address = caseRegistryAddress();
  if (!address) {
    logger.warn({ kind: input.kind, escrowId: input.escrowId }, "caseRegistry.notConfigured");
    return;
  }
  const caseId = caseIdOf(input.escrowId);
  const record = await tx.caseChainRecord.upsert({
      where: { dedupeKey: input.dedupeKey },
      create: {
        escrowId: input.escrowId,
        milestoneId: input.milestoneId ?? null,
        disputeId: input.disputeId ?? null,
        milestoneIndex: input.milestoneIndex,
        kind: input.kind,
        caseId,
        args: input.args,
        contractAddress: address,
        dedupeKey: input.dedupeKey,
      },
      update: {},
    });
  await enqueue(
    tx,
    {
      aggregateType: "case_chain_record",
      aggregateId: record.id,
      eventType: CASE_RECORD_JOB,
      queue: input.kind === "EVIDENCE_ANCHOR" ? QUEUES.CHAIN_RELAY_EVIDENCE : QUEUES.CHAIN_RELAY_AUTOMATION,
      jobName: CASE_RECORD_JOB,
      dedupeKey: `case:${input.dedupeKey}`,
      payload: { recordId: record.id },
    },
    {
      requestId: ctx.requestId,
      actorType: ctx.actor.type,
      actorId: ctx.actor.type === "USER" ? ctx.actor.userId : null,
    }
  );
}

function callFor(kind: string, caseId: Hex, milestone: number, a: Record<string, string | number>) {
  const m = milestone;
  switch (kind) {
    case "EVIDENCE_ANCHOR":
      return { functionName: "anchorEvidence", args: [caseId, m, Number(a.attempt), a.merkleRoot as Hex, a.manifestHash as Hex] };
    case "DISPUTE_OPEN":
      return { functionName: "openDispute", args: [caseId, m, BigInt(a.frozenPaise), a.reasonHash as Hex] };
    case "DISPUTE_RULING":
      return {
        functionName: "recordRuling",
        args: [caseId, m, BigInt(a.freelancerPaise), BigInt(a.clientPaise), a.rulingHash as Hex],
      };
    case "PAYOUT_RECORD":
      return { functionName: "recordPayout", args: [caseId, m, a.payoutRefHash as Hex] };
    default:
      throw new Error(`Unknown case record kind ${kind}`);
  }
}

/** Worker side: send one queued CaseRegistry write and store its receipt. Idempotent per record. */
export async function executeCaseRecord(recordId: string): Promise<{ status: string; txHash?: string }> {
  const rec = await withSystem("caseRegistry.load", (tx) => tx.caseChainRecord.findUnique({ where: { id: recordId } }));
  if (!rec) throw new Error(`case_chain_record ${recordId} not found`);
  if (rec.status === "CONFIRMED") return { status: "CONFIRMED", txHash: rec.txHash ?? undefined };

  const address = getAddress(rec.contractAddress ?? caseRegistryAddress() ?? "0x0");
  const relayer = getRelayerClients()[rec.kind === "EVIDENCE_ANCHOR" ? "EVIDENCE_ANCHOR" : "AUTOMATION"];
  const pub = getPublicClient();
  const call = callFor(rec.kind, rec.caseId as Hex, rec.milestoneIndex, rec.args as Record<string, string | number>);

  try {
    // Dependent steps (ruling after open, payout after ruling) are queued in order; the simulation
    // surfaces WrongDisputeStatus while a predecessor is still pending so the job retries.
    await pub.simulateContract({
      address,
      abi: caseRegistryAbi,
      functionName: call.functionName as never,
      args: call.args as never,
      account: relayer.account!,
    });
    const hash = await relayer.writeContract({
      address,
      abi: caseRegistryAbi,
      functionName: call.functionName as never,
      args: call.args as never,
      account: relayer.account!,
      chain: relayer.chain,
    });
    await withSystem("caseRegistry.sent", (tx) =>
      tx.caseChainRecord.update({ where: { id: rec.id }, data: { txHash: hash } })
    );
    const receipt = await pub.waitForTransactionReceipt({ hash, confirmations: 1 });
    const ok = receipt.status === "success";
    await withSystem("caseRegistry.receipt", (tx) =>
      tx.caseChainRecord.update({
        where: { id: rec.id },
        data: { status: ok ? "CONFIRMED" : "FAILED", blockNumber: receipt.blockNumber, error: ok ? null : "reverted" },
      })
    );
    logger.info({ kind: rec.kind, escrowId: rec.escrowId, hash, ok }, "caseRegistry.recorded");
    return { status: ok ? "CONFIRMED" : "FAILED", txHash: hash };
  } catch (err) {
    const name = extractContractErrorName(err);
    await withSystem("caseRegistry.error", (tx) =>
      tx.caseChainRecord.update({
        where: { id: rec.id },
        data: { error: name ?? (err instanceof Error ? err.message.slice(0, 500) : String(err)) },
      })
    );
    throw err; // BullMQ retries with backoff
  }
}

/** Records shown to escrow parties (RLS-scoped by the caller's transaction). */
export async function listCaseRecords(tx: Tx, escrowId: string) {
  const rows = await tx.caseChainRecord.findMany({ where: { escrowId }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    milestoneIndex: r.milestoneIndex,
    status: r.status,
    caseId: r.caseId,
    args: r.args,
    txHash: r.txHash,
    contractAddress: r.contractAddress,
    blockNumber: r.blockNumber?.toString() ?? null,
    explorerUrl: r.txHash ? `https://sepolia.etherscan.io/tx/${r.txHash}` : null,
    createdAt: r.createdAt.toISOString(),
  }));
}
