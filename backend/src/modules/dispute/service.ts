import { getAddress, type Address } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { encodeCursor } from "../../shared/http/pagination";
import { toMoneyString } from "../../shared/money";
import { record as auditRecord } from "../audit";
import {
  DisputeTierOn,
  MilestoneStatusOn,
  prepareUserTx,
  readDispute,
  readEscrowSnapshot,
  resolverAddress,
  ResolutionTypeOn,
  type OnChainDispute,
} from "../blockchain";

export async function requestFreelancerDispute(
  ctx: Ctx,
  tx: Tx,
  milestoneId: string,
  reason: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const ms = await tx.milestone.findUnique({
    where: { id: milestoneId },
    include: { escrow: { include: { participants: true } }, dispute: true },
  });
  if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
  const fl = ms.escrow.participants.find((p) => p.role === "FREELANCER");
  if (!fl || fl.userId !== userId) {
    throw new ApiError("FORBIDDEN", "Only the FREELANCER can request a dispute");
  }
  if (!["SUBMITTED", "REVISION_REQUESTED"].includes(ms.status)) {
    throw new ApiError("INVALID_STATE", "Milestone is not in a reviewable/revision state");
  }
  if (ms.dispute) {
    throw new ApiError("INVALID_STATE", "A dispute already exists for this milestone");
  }

  const dispute = await tx.dispute.create({
    data: {
      escrowId: ms.escrowId,
      milestoneId: ms.id,
      milestoneIndex: ms.index,
      origin: "FREELANCER_REQUEST",
      status: "OPENED",
      onChainTier: "NONE",
      frozenAmount: ms.amount,
      currency: ms.currency,
      openedById: userId,
    },
  });

  await auditRecord(
    tx,
    {
      action: "dispute.freelancer_requested",
      entityType: "dispute",
      entityId: dispute.id,
      toState: "OPENED",
      reason,
      metadata: { escrowId: ms.escrowId, milestoneId: ms.id, fundsFrozen: false },
    },
    ctx
  );

  return {
    dispute,
    warning: "Off-chain dispute request recorded. Funds are NOT frozen on-chain.",
  };
}

export async function listDisputes(
  ctx: Ctx,
  tx: Tx,
  filters: { limit: number; cursor?: { c: string; i: string } | null }
) {
  const userId = ctx.actor.type === "SYSTEM" ? null : ctx.actor.userId;
  const rows = await tx.dispute.findMany({
    where: {
      ...(userId
        ? {
            escrow: {
              OR: [{ createdById: userId }, { participants: { some: { userId } } }],
            },
          }
        : {}),
      ...(filters.cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(filters.cursor.c) } },
              { createdAt: new Date(filters.cursor.c), id: { lt: filters.cursor.i } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filters.limit + 1,
  });
  const hasMore = rows.length > filters.limit;
  const items = hasMore ? rows.slice(0, filters.limit) : rows;
  const nextCursor = hasMore ? encodeCursor(items[items.length - 1]) : null;
  return { items, nextCursor };
}

/** JSON-safe view of `DisputeResolver.disputes(id, i)` (bigints as decimal strings). */
function serializeOnChainDispute(resolver: Address, d: OnChainDispute) {
  return {
    contract: resolver,
    tier: DisputeTierOn[d.tier],
    negotiationEndUnix: d.negotiationEnd.toString(),
    hasOffer: d.hasOffer,
    offerBy: d.hasOffer ? d.offerBy : null,
    offerFreelancerWei: d.offerFreelancer.toString(),
    aiEligible: d.aiEligible,
    aiReportHash: d.aiReportHash,
    rulingHash: d.rulingHash,
    resolution: d.tier === DisputeTierOn.Settled ? ResolutionTypeOn[d.resolution] : null,
  };
}

export async function getDisputeDetail(ctx: Ctx, tx: Tx, disputeId: string) {
  void ctx;
  const dispute = await tx.dispute.findUnique({
    where: { id: disputeId },
    include: {
      offers: { orderBy: { proposedAt: "desc" } },
      assignments: { orderBy: { offeredAt: "desc" } },
      evidenceSnapshots: { orderBy: { version: "desc" } },
      aiReviews: { orderBy: { attempt: "desc" } },
      escrow: { select: { onChainEscrowId: true, deployment: true } },
    },
  });
  if (!dispute) throw new ApiError("NOT_FOUND", "Dispute not found");
  const { escrow, ...row } = dispute;

  // On-chain dispute record lives on the DisputeResolver (not the vault). Best-effort: an RPC
  // failure or a deployment without a resolver must not break the DB-backed detail view.
  let onChain: ReturnType<typeof serializeOnChainDispute> | null = null;
  let onChainError: string | null = null;
  if (escrow.deployment?.disputeResolverAddress && escrow.onChainEscrowId !== null) {
    try {
      const resolver = resolverAddress(escrow.deployment);
      const d = await readDispute(
        resolver,
        BigInt(toMoneyString(escrow.onChainEscrowId)),
        dispute.milestoneIndex
      );
      onChain = serializeOnChainDispute(resolver, d);
    } catch (err) {
      onChainError = err instanceof Error ? err.message : String(err);
    }
  }
  return { ...row, onChain, onChainError };
}

export async function prepareProposeOffer(
  ctx: Ctx,
  tx: Tx,
  disputeId: string,
  input: { walletId: string; freelancerAmountWei: bigint }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const dispute = await tx.dispute.findUnique({
    where: { id: disputeId },
    include: {
      escrow: { include: { participants: true, deployment: true } },
      milestone: true,
    },
  });
  if (!dispute || !dispute.escrow.deploymentId || dispute.escrow.onChainEscrowId === null) {
    throw new ApiError("NOT_FOUND", "On-chain dispute not found");
  }
  const participant = dispute.escrow.participants.find((p) => p.userId === userId);
  const wallet = await tx.walletLink.findUnique({ where: { id: input.walletId } });
  if (!participant || !wallet || wallet.address !== participant.walletAddress) {
    throw new ApiError("WALLET_MISMATCH", "Wallet must match your bound participant wallet");
  }
  if (input.freelancerAmountWei > BigInt(toMoneyString(dispute.milestone.amount))) {
    throw new ApiError("VALIDATION_FAILED", "Offer exceeds milestone amount");
  }

  // Vault state + the dispute record from the DisputeResolver (deployment row carries its address).
  const snap = await readEscrowSnapshot(
    {
      address: getAddress(dispute.escrow.contractAddress!),
      disputeResolverAddress: dispute.escrow.deployment?.disputeResolverAddress ?? null,
    },
    BigInt(toMoneyString(dispute.escrow.onChainEscrowId))
  );
  if (
    snap.milestones[dispute.milestoneIndex].status !== MilestoneStatusOn.Disputed ||
    snap.dispute?.tier !== DisputeTierOn.Negotiation
  ) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Dispute is not in Negotiation tier");
  }
  if (snap.blockTimestamp > snap.dispute.negotiationEnd) {
    throw new ApiError("NEGOTIATION_CLOSED", "Negotiation window has expired");
  }

  return prepareUserTx(ctx, tx, {
    deploymentId: dispute.escrow.deploymentId,
    escrowId: dispute.escrowId,
    milestoneId: dispute.milestoneId,
    disputeId: dispute.id,
    walletAddress: getAddress(wallet.address),
    action: "PROPOSE_OFFER",
    functionName: "proposeOffer",
    args: [BigInt(toMoneyString(dispute.escrow.onChainEscrowId)), input.freelancerAmountWei],
    chainDeadlineUnix: Number(snap.dispute.negotiationEnd),
  });
}

export async function prepareAcceptOffer(
  ctx: Ctx,
  tx: Tx,
  disputeId: string,
  offerId: string,
  walletId: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const offer = await tx.disputeOffer.findUnique({
    where: { id: offerId },
    include: {
      dispute: { include: { escrow: { include: { participants: true, deployment: true } } } },
    },
  });
  if (!offer || offer.disputeId !== disputeId) {
    throw new ApiError("NOT_FOUND", "Offer not found");
  }
  if (offer.status !== "STANDING") {
    throw new ApiError("OFFER_SUPERSEDED", "Offer is no longer the standing offer");
  }
  const dispute = offer.dispute;
  if (!dispute.escrow.deploymentId || dispute.escrow.onChainEscrowId === null) {
    throw new ApiError("INVALID_STATE", "Escrow not on-chain");
  }
  const participant = dispute.escrow.participants.find((p) => p.userId === userId);
  const wallet = await tx.walletLink.findUnique({ where: { id: walletId } });
  if (!participant || !wallet || wallet.address !== participant.walletAddress) {
    throw new ApiError("WALLET_MISMATCH", "Wallet must match participant");
  }

  // Vault state + the dispute record from the DisputeResolver (deployment row carries its address).
  const snap = await readEscrowSnapshot(
    {
      address: getAddress(dispute.escrow.contractAddress!),
      disputeResolverAddress: dispute.escrow.deployment?.disputeResolverAddress ?? null,
    },
    BigInt(toMoneyString(dispute.escrow.onChainEscrowId))
  );
  if (
    !snap.dispute?.hasOffer ||
    snap.dispute.offerBy.toLowerCase() === wallet.address.toLowerCase()
  ) {
    throw new ApiError("WALLET_MISMATCH", "Only the counterparty can accept the standing offer");
  }
  if (
    snap.dispute.offerBy.toLowerCase() !== offer.proposerAddress.toLowerCase() ||
    snap.dispute.offerFreelancer !== BigInt(toMoneyString(offer.freelancerAmount))
  ) {
    throw new ApiError("OFFER_SUPERSEDED", "On-chain standing offer has changed");
  }

  return prepareUserTx(ctx, tx, {
    deploymentId: dispute.escrow.deploymentId,
    escrowId: dispute.escrowId,
    milestoneId: dispute.milestoneId,
    disputeId: dispute.id,
    walletAddress: getAddress(wallet.address),
    action: "ACCEPT_OFFER",
    functionName: "acceptOffer",
    args: [BigInt(toMoneyString(dispute.escrow.onChainEscrowId))],
    chainDeadlineUnix: Number(snap.dispute.negotiationEnd),
  });
}

export async function rejectOfferOffchain(
  ctx: Ctx,
  tx: Tx,
  disputeId: string,
  offerId: string,
  note?: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const offer = await tx.disputeOffer.findUnique({
    where: { id: offerId },
    include: { dispute: { include: { escrow: { include: { participants: true } } } } },
  });
  if (!offer || offer.disputeId !== disputeId) throw new ApiError("NOT_FOUND", "Offer not found");
  const participant = offer.dispute.escrow.participants.find((p) => p.userId === userId);
  if (!participant || participant.role === offer.proposerRole) {
    throw new ApiError("FORBIDDEN", "Only the counterparty can mark an offer rejected");
  }

  const updated = await tx.disputeOffer.update({
    where: { id: offer.id },
    data: { rejectedAt: new Date(), rejectionNote: note ?? null },
  });
  await auditRecord(
    tx,
    {
      action: "dispute.offer_rejected_offchain",
      entityType: "dispute_offer",
      entityId: offer.id,
      reason: note ?? null,
      metadata: { escrowId: offer.dispute.escrowId, disputeId },
    },
    ctx
  );
  return updated;
}

export async function getAiReviewSummary(ctx: Ctx, tx: Tx, disputeId: string) {
  void ctx;
  return tx.aIReview.findMany({
    where: { disputeId },
    orderBy: { attempt: "desc" },
    select: {
      id: true,
      purpose: true,
      attempt: true,
      status: true,
      verdict: true,
      confidence: true,
      findings: true,
      unmetCriteria: true,
      missingEvidence: true,
      contradictions: true,
      reportHash: true,
      autoEligible: true,
      completedAt: true,
    },
  });
}
