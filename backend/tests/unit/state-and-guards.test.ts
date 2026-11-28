import { describe, expect, it } from "vitest";
import {
  classifyRelayRevert,
  DisputeTierOn,
  EscrowStatusOn,
  MilestoneStatusOn,
} from "../../src/modules/blockchain";
import {
  evaluateNegotiationEndGuard,
  evaluateReviewDeadlineGuard,
  evaluateWorkDeadlineGuard,
} from "../../src/modules/deadline";
import { buildRejectionReasonRef, expectedMilestoneStatus } from "../../src/modules/escrow";

describe("State mappings, deadline guards, and revert classification", () => {
  it("maps expectedMilestoneStatus accurately", () => {
    expect(
      expectedMilestoneStatus(
        { status: EscrowStatusOn.Active, current: 0 },
        { status: MilestoneStatusOn.Pending, deadline: 100n, rejections: 0 },
        0,
        { tier: DisputeTierOn.None },
        false
      )
    ).toEqual(["IN_PROGRESS"]);

    expect(
      expectedMilestoneStatus(
        { status: EscrowStatusOn.Active, current: 0 },
        { status: MilestoneStatusOn.Pending, deadline: 100n, rejections: 1 },
        0,
        { tier: DisputeTierOn.None },
        false
      )
    ).toEqual(["REVISION_REQUESTED"]);

    expect(
      expectedMilestoneStatus(
        { status: EscrowStatusOn.Active, current: 0 },
        { status: MilestoneStatusOn.Disputed, deadline: 100n, rejections: 2 },
        0,
        { tier: DisputeTierOn.Arbitration },
        true
      )
    ).toEqual(["SETTLEMENT_PENDING"]);
  });

  it("enforces strict > edges on WORK_DEADLINE, REVIEW_DEADLINE, and PAUSE_GRACE_SECONDS", () => {
    const baseSnap = {
      blockNumber: 10n,
      blockTimestamp: 160n,
      paused: false,
      escrow: {
        client: "0x0000000000000000000000000000000000000001" as const,
        freelancer: "0x0000000000000000000000000000000000000002" as const,
        workWindow: 100n,
        reviewWindow: 100n,
        current: 0,
        status: EscrowStatusOn.Active,
        total: 100n,
      },
      milestones: [
        {
          amount: 100n,
          deadline: 100n,
          reviewDeadline: 200n,
          status: MilestoneStatusOn.Pending,
          rejections: 0,
          proofCid: "",
          evidenceRoot: ("0x" + "0".repeat(64)) as `0x${string}`,
        },
      ],
    };

    expect(
      evaluateWorkDeadlineGuard({
        milestoneIndex: 0,
        expectedChainDeadline: 100n,
        gracePeriodSec: 60,
        snap: baseSnap, // 160 <= 100 + 60
      })
    ).toBe("TOO_EARLY");

    expect(
      evaluateWorkDeadlineGuard({
        milestoneIndex: 0,
        expectedChainDeadline: 100n,
        gracePeriodSec: 60,
        snap: { ...baseSnap, blockTimestamp: 161n },
      })
    ).toBe("ACT");

    const submittedSnap = {
      ...baseSnap,
      blockTimestamp: 250n,
      milestones: [{ ...baseSnap.milestones[0], status: MilestoneStatusOn.Submitted }],
    };
    expect(
      evaluateReviewDeadlineGuard({
        milestoneIndex: 0,
        expectedReviewDeadline: 200n,
        unpausedAt: new Date(200_000),
        pauseGraceSeconds: 120,
        snap: submittedSnap, // 250 <= 200 + 120
      })
    ).toBe("PAUSED_HOLD");

    expect(
      evaluateReviewDeadlineGuard({
        milestoneIndex: 0,
        expectedReviewDeadline: 200n,
        unpausedAt: new Date(100_000),
        pauseGraceSeconds: 120,
        snap: submittedSnap, // 250 > 100 + 120
      })
    ).toBe("ACT");
  });

  it("evaluates NEGOTIATION_END guard and classifies contract reverts", () => {
    const disputedSnap = {
      blockNumber: 10n,
      blockTimestamp: 301n,
      paused: false,
      escrow: {
        client: "0x0000000000000000000000000000000000000001" as const,
        freelancer: "0x0000000000000000000000000000000000000002" as const,
        workWindow: 100n,
        reviewWindow: 100n,
        current: 0,
        status: EscrowStatusOn.Active,
        total: 100n,
      },
      milestones: [
        {
          amount: 100n,
          deadline: 100n,
          reviewDeadline: 200n,
          status: MilestoneStatusOn.Disputed,
          rejections: 2,
          proofCid: "cid",
          evidenceRoot: ("0x" + "0".repeat(64)) as `0x${string}`,
        },
      ],
      dispute: {
        tier: DisputeTierOn.Negotiation,
        negotiationEnd: 300n,
        offerBy: "0x0000000000000000000000000000000000000000" as const,
        offerFreelancer: 0n,
        hasOffer: false,
        aiEligible: false,
        aiReportHash: ("0x" + "0".repeat(64)) as `0x${string}`,
        rulingHash: ("0x" + "0".repeat(64)) as `0x${string}`,
        resolution: 0,
      },
    };
    expect(evaluateNegotiationEndGuard({ milestoneIndex: 0, snap: disputedSnap })).toBe("ACT");
    expect(classifyRelayRevert("AllocationMismatch")).toBe("contract_defect");
    expect(classifyRelayRevert("WrongMilestoneStatus")).toBe("benign_race");
    expect(classifyRelayRevert("EnforcedPause")).toBe("paused");
    expect(buildRejectionReasonRef("REV_SCOPE", "Missing login page")).toMatch(/^mlk1:rej:REV_SCOPE:[0-9a-f]{64}$/);
  });
});
