import type { AcceptanceCriterion } from "../../shared/http/schemas";
import type { AIReviewOutput } from "../ai-review";

export type PolicyInput = {
  featureFlagGlobal: boolean;
  escrow: {
    autoResolveEnabled: boolean;
    autoResolveConsentAt: Date | null;
    policySnapshot: {
      minConfidence: string;
      maxAutoReleaseWei: string;
      version: number;
    };
  };
  chain: {
    milestoneStatus: string;
    latestTs: bigint;
    reviewDeadline: bigint;
    proofCid: string;
    milestoneAmountWei: bigint;
  };
  objectionsSinceSubmission: number;
  submission: {
    status: string;
    manifestCid: string | null;
    merkleRoot: string | null;
  };
  criteria: AcceptanceCriterion[];
  snapshotItems: {
    status: string;
    suspicious: boolean;
    mime: string;
  }[];
  recomputedRoot: string | null;
  manifestCidRecomputed: string | null;
  review: {
    status: string;
    requestedModel: string;
    servedModel: string | null;
    output: AIReviewOutput | null;
  } | null;
  counterEvidenceCount: number;
  preScanSuspicious: boolean;
};

export type EligibilityDecision = {
  aiPassed: boolean;
  checks: Record<string, boolean>;
  policyVersion: number;
};

export function evaluateDeterministicCriteria(
  criteria: AcceptanceCriterion[],
  items: { mime: string }[]
): { criterionId: string; pass: boolean }[] {
  return criteria.map((c) => {
    if (!c.checkMethod) return { criterionId: c.id, pass: false };
    if (c.checkMethod.type === "FILE_PRESENT") {
      const targetMime = c.checkMethod.mime;
      return {
        criterionId: c.id,
        pass: items.some((i) => i.mime === targetMime),
      };
    }
    if (c.checkMethod.type === "FILE_COUNT_MIN") {
      return {
        criterionId: c.id,
        pass: items.length >= c.checkMethod.n,
      };
    }
    return { criterionId: c.id, pass: false };
  });
}

export function decideAutoRelease(c: PolicyInput): EligibilityDecision {
  const p = c.escrow.policySnapshot;
  const det = evaluateDeterministicCriteria(c.criteria, c.snapshotItems);

  const checks = {
    featureFlagGlobal: c.featureFlagGlobal,
    escrowConsent: c.escrow.autoResolveEnabled && c.escrow.autoResolveConsentAt !== null,
    clientSilent:
      c.chain.milestoneStatus === "Submitted" && c.chain.latestTs > c.chain.reviewDeadline,
    noExplicitObjection: c.objectionsSinceSubmission === 0,
    freelancerSubmitted:
      c.submission.status === "ON_CHAIN" &&
      c.submission.manifestCid !== null &&
      c.chain.proofCid === c.submission.manifestCid,
    criteriaStructured:
      c.criteria.length > 0 &&
      c.criteria.every((k) => k.kind === "OBJECTIVE" && k.checkMethod !== null),
    evidenceIntegrity:
      c.snapshotItems.length > 0 &&
      c.snapshotItems.every((v) => v.status === "VERIFIED" && !v.suspicious) &&
      c.recomputedRoot !== null &&
      c.recomputedRoot === c.submission.merkleRoot &&
      c.manifestCidRecomputed !== null &&
      c.manifestCidRecomputed === c.submission.manifestCid,
    aiOutputValid:
      c.review?.status === "COMPLETED" &&
      c.review.servedModel !== null &&
      c.review.servedModel === c.review.requestedModel &&
      c.review.output !== null,
    objectiveChecksPass:
      c.review?.output?.verdict === "PASS" &&
      c.review.output.unmet_criteria.length === 0 &&
      c.review.output.missing_evidence.length === 0 &&
      det.every((x) => x.pass),
    noConflictingEvidence:
      (c.review?.output?.contradictions.length ?? 1) === 0 && c.counterEvidenceCount === 0,
    noInjectionSignal: !c.preScanSuspicious && c.review?.output?.injection_suspected === false,
    modelSaysEligible: c.review?.output?.auto_resolution_eligible === true,
    confidenceOk: (c.review?.output?.confidence ?? 0) >= Number(p.minConfidence),
    valueWithinLimit: c.chain.milestoneAmountWei <= BigInt(p.maxAutoReleaseWei),
  };

  return {
    aiPassed: Object.values(checks).every(Boolean),
    checks,
    policyVersion: p.version,
  };
}
