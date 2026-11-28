import {
  DisputeTierOn,
  EscrowStatusOn,
  MilestoneStatusOn,
  type EscrowSnapshot,
} from "../blockchain";

export type ChainGuardVerdict = "ACT" | "TOO_EARLY" | "SATISFIED" | "SUPERSEDED" | "PAUSED_HOLD";

export function evaluateWorkDeadlineGuard(params: {
  milestoneIndex: number;
  expectedChainDeadline: bigint;
  gracePeriodSec: number;
  snap: EscrowSnapshot;
}): ChainGuardVerdict {
  const { snap, milestoneIndex, expectedChainDeadline, gracePeriodSec } = params;
  if (snap.paused) return "PAUSED_HOLD";
  if (snap.escrow.status !== EscrowStatusOn.Active) return "SATISFIED";
  if (snap.escrow.current !== milestoneIndex) return "SATISFIED";

  const ms = snap.milestones[milestoneIndex];
  if (!ms || ms.status !== MilestoneStatusOn.Pending) return "SATISFIED";
  if (ms.deadline !== expectedChainDeadline) return "SUPERSEDED";

  if (snap.blockTimestamp <= ms.deadline + BigInt(gracePeriodSec)) {
    return "TOO_EARLY";
  }
  return "ACT";
}

export function evaluateReviewDeadlineGuard(params: {
  milestoneIndex: number;
  expectedReviewDeadline: bigint;
  unpausedAt: Date | null;
  pauseGraceSeconds: number;
  snap: EscrowSnapshot;
}): ChainGuardVerdict {
  const { snap, milestoneIndex, expectedReviewDeadline, unpausedAt, pauseGraceSeconds } = params;
  if (snap.paused) return "PAUSED_HOLD";
  if (snap.escrow.status !== EscrowStatusOn.Active) return "SATISFIED";
  if (snap.escrow.current !== milestoneIndex) return "SATISFIED";

  const ms = snap.milestones[milestoneIndex];
  if (!ms || ms.status !== MilestoneStatusOn.Submitted) return "SATISFIED";
  if (ms.reviewDeadline !== expectedReviewDeadline) return "SUPERSEDED";

  if (snap.blockTimestamp <= ms.reviewDeadline) {
    return "TOO_EARLY";
  }
  if (unpausedAt) {
    const unpausedUnix = BigInt(Math.floor(unpausedAt.getTime() / 1000));
    if (snap.blockTimestamp <= unpausedUnix + BigInt(pauseGraceSeconds)) {
      return "PAUSED_HOLD";
    }
  }
  return "ACT";
}

export function evaluateNegotiationEndGuard(params: {
  milestoneIndex: number;
  snap: EscrowSnapshot;
}): ChainGuardVerdict {
  const { snap, milestoneIndex } = params;
  if (snap.paused) return "PAUSED_HOLD";
  if (snap.escrow.status !== EscrowStatusOn.Active) return "SATISFIED";
  if (snap.escrow.current !== milestoneIndex) return "SATISFIED";

  const ms = snap.milestones[milestoneIndex];
  if (!ms || ms.status !== MilestoneStatusOn.Disputed) return "SATISFIED";
  if (!snap.dispute || snap.dispute.tier !== DisputeTierOn.Negotiation) return "SATISFIED";
  if (snap.blockTimestamp <= snap.dispute.negotiationEnd) return "TOO_EARLY";
  return "ACT";
}
