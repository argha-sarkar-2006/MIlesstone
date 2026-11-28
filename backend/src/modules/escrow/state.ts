import type { MilestoneStatus } from "@prisma/client";
import { DisputeTierOn, EscrowStatusOn, MilestoneStatusOn } from "../blockchain";

export type OnEscrow = {
  status: EscrowStatusOn;
  current: number;
};

export type OnMilestone = {
  status: MilestoneStatusOn;
  deadline: bigint;
  rejections: number;
};

export type OnDispute = {
  tier: DisputeTierOn;
};

export function expectedMilestoneStatus(
  e: OnEscrow,
  m: OnMilestone,
  i: number,
  d: OnDispute,
  hasLiveArbitration: boolean
): MilestoneStatus[] {
  if (e.status === EscrowStatusOn.Cancelled) return ["REFUNDED"];
  switch (m.status) {
    case MilestoneStatusOn.Pending:
      if (e.status === EscrowStatusOn.Open || i > e.current || m.deadline === 0n) {
        return ["PENDING"];
      }
      return [m.rejections === 1 ? "REVISION_REQUESTED" : "IN_PROGRESS"];
    case MilestoneStatusOn.Submitted:
      return ["SUBMITTED"];
    case MilestoneStatusOn.Disputed:
      return hasLiveArbitration && d.tier === DisputeTierOn.Arbitration
        ? ["SETTLEMENT_PENDING"]
        : ["DISPUTED"];
    case MilestoneStatusOn.Released:
      return ["SETTLED"];
    case MilestoneStatusOn.Refunded:
      return ["REFUNDED"];
    default: {
      const exhaustive: never = m.status;
      throw new Error(`Unhandled on-chain milestone status: ${exhaustive}`);
    }
  }
}
