import { keccak256Canonical } from "../../shared/canonical";
import type { AIReviewOutput } from "./schema";

export function buildCanonicalAIReport(params: {
  reviewId: string;
  purpose: "CLIENT_SILENCE_CHECK" | "DISPUTE_ASSESSMENT";
  chainId: number | null;
  contract: string | null;
  chainEscrowId: string | null;
  milestoneIndex: number;
  inputs: {
    criteriaHash: string;
    snapshotId: string | null;
    merkleRoot: string | null;
    manifestCid: string | null;
    itemShas: string[];
  };
  requestedModel: string;
  servedModel: string | null;
  promptVersion: string;
  promptHash: string;
  status: string;
  output: AIReviewOutput | null;
  error?: string | null;
  createdAt: string;
}) {
  const report = {
    schema: "milestonelock.ai-report.v1" as const,
    reviewId: params.reviewId,
    purpose: params.purpose,
    subject: {
      chainId: params.chainId,
      contract: params.contract?.toLowerCase() ?? null,
      escrowId: params.chainEscrowId,
      milestoneIndex: params.milestoneIndex,
    },
    inputs: params.inputs,
    model: {
      requested: params.requestedModel,
      served: params.servedModel,
    },
    promptVersion: params.promptVersion,
    promptHash: params.promptHash,
    status: params.status,
    output: params.output,
    ...(params.error ? { error: params.error } : {}),
    createdAt: params.createdAt,
  };

  const reportHash = keccak256Canonical(report);
  return { report, reportHash };
}
