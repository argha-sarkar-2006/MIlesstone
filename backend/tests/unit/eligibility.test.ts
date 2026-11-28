import { describe, expect, it } from "vitest";
import { computeMaxAutoReleaseWei } from "../../src/shared/money";
import { decideAutoRelease, type PolicyInput } from "../../src/modules/dispute";

function validPolicyInput(): PolicyInput {
  return {
    featureFlagGlobal: true,
    escrow: {
      autoResolveEnabled: true,
      autoResolveConsentAt: new Date("2026-11-28T00:00:00Z"),
      policySnapshot: {
        minConfidence: "0.95",
        maxAutoReleaseWei: "16666666666666666",
        version: 1,
      },
    },
    chain: {
      milestoneStatus: "Submitted",
      latestTs: 1001n,
      reviewDeadline: 1000n,
      proofCid: "bafkreitestcid",
      milestoneAmountWei: 5_000_000_000_000_000n,
    },
    objectionsSinceSubmission: 0,
    submission: {
      status: "ON_CHAIN",
      manifestCid: "bafkreitestcid",
      merkleRoot: "0x" + "aa".repeat(32),
    },
    criteria: [
      {
        id: "c1",
        text: "Upload PDF report",
        kind: "OBJECTIVE",
        checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" },
      },
    ],
    snapshotItems: [{ status: "VERIFIED", suspicious: false, mime: "application/pdf" }],
    recomputedRoot: "0x" + "aa".repeat(32),
    manifestCidRecomputed: "bafkreitestcid",
    review: {
      status: "COMPLETED",
      requestedModel: "claude-opus-4-5",
      servedModel: "claude-opus-4-5",
      output: {
        schema_version: "ai-review.v1",
        verdict: "PASS",
        confidence: 0.98,
        findings: [
          {
            criterion_id: "c1",
            status: "MET",
            explanation: "PDF deliverable verified",
            evidence_refs: ["ev1"],
          },
        ],
        unmet_criteria: [],
        missing_evidence: [],
        contradictions: [],
        evidence_refs: ["ev1"],
        auto_resolution_eligible: true,
        injection_suspected: false,
        reasoning: "All criteria met",
      },
    },
    counterEvidenceCount: 0,
    preScanSuspicious: false,
  };
}

describe("Auto-release eligibility & wei cap", () => {
  it("converts Rs 5,000 paise cap at 300,000 INR/ETH to 16666666666666666 wei", () => {
    expect(computeMaxAutoReleaseWei(500_000, 300_000).toString()).toBe("16666666666666666");
  });

  it("passes when every single condition holds", () => {
    const res = decideAutoRelease(validPolicyInput());
    expect(res.aiPassed).toBe(true);
    expect(Object.values(res.checks).every(Boolean)).toBe(true);
  });

  it("fails closed when any single condition breaks", () => {
    const cases: ((p: PolicyInput) => void)[] = [
      (p) => { p.featureFlagGlobal = false; },
      (p) => { p.escrow.autoResolveEnabled = false; },
      (p) => { p.escrow.autoResolveConsentAt = null; },
      (p) => { p.chain.latestTs = p.chain.reviewDeadline; },
      (p) => { p.objectionsSinceSubmission = 1; },
      (p) => { p.submission.status = "ON_CHAIN_UNMATCHED"; },
      (p) => { p.criteria[0].kind = "SUBJECTIVE"; },
      (p) => { p.snapshotItems[0].suspicious = true; },
      (p) => { p.recomputedRoot = "0x" + "bb".repeat(32); },
      (p) => { p.review!.servedModel = "claude-fallback"; },
      (p) => { p.review!.output!.verdict = "FAIL"; },
      (p) => { p.counterEvidenceCount = 1; },
      (p) => { p.preScanSuspicious = true; },
      (p) => { p.review!.output!.auto_resolution_eligible = false; },
      (p) => { p.review!.output!.confidence = 0.94; },
      (p) => { p.chain.milestoneAmountWei = 16666666666666667n; },
    ];

    for (const mutate of cases) {
      const input = validPolicyInput();
      mutate(input);
      expect(decideAutoRelease(input).aiPassed).toBe(false);
    }
  });
});
