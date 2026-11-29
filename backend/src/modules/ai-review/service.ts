import { Prisma } from "@prisma/client";
import { withSystem } from "../../shared/db/context";
import { enqueue } from "../../shared/outbox/enqueue";
import { AcceptanceCriterionSchema } from "../../shared/http/schemas";
import { keccak256Canonical } from "../../shared/canonical";
import { QUEUES } from "../../shared/queue/names";
import { getEvidenceBuffer, getEvidenceBucket } from "../evidence";
import { runAIReview } from "./index";
import { buildCanonicalAIReport } from "./report";

export async function processAIReviewJob(aiReviewId: string): Promise<void> {
  const start = Date.now();
  const review = await withSystem("ai_review.load", async (tx) => {
    const row = await tx.aIReview.findUnique({
      where: { id: aiReviewId },
      include: {
        milestone: {
          include: {
            escrow: true,
            clientObjections: { orderBy: { createdAt: "desc" }, take: 5 },
          },
        },
        dispute: true,
        submission: true,
        snapshot: { include: { items: { include: { evidenceVersion: true } } } },
      },
    });
    if (!row || row.status !== "QUEUED") return null;
    await tx.aIReview.update({
      where: { id: row.id },
      data: { status: "RUNNING", startedAt: new Date() },
    });
    return row;
  });

  if (!review) return;

  const criteria = AcceptanceCriterionSchema.array().parse(review.milestone.acceptanceCriteria);

  const versions = review.snapshot?.items.length
    ? review.snapshot.items.map((i) => i.evidenceVersion)
    : await withSystem("ai_review.load_versions", (tx) =>
        tx.evidenceVersion.findMany({
          where: {
            status: "VERIFIED",
            evidence: { milestoneId: review.milestoneId },
          },
        })
      );

  const evidenceItems: { id: string; sha256: string; mime: string; extractedText: string }[] = [];
  for (const v of versions) {
    let extractedText = `[file ${v.originalFilename}, sha256=${v.sha256 ?? "none"}]`;
    if (v.extractedKey) {
      try {
        const buf = await getEvidenceBuffer(v.bucket || getEvidenceBucket(), v.extractedKey);
        const parsed = JSON.parse(buf.toString("utf8")) as { extractedText?: string };
        if (parsed.extractedText) extractedText = parsed.extractedText;
      } catch {
        // Keep metadata summary if extracted object unavailable
      }
    }
    evidenceItems.push({
      id: v.id,
      sha256: v.sha256 ?? "",
      mime: v.detectedMime ?? v.declaredMime,
      extractedText,
    });
  }

  const policyParts = [
    review.milestone.escrow.description ? `Escrow policy/scope: ${review.milestone.escrow.description}` : null,
    review.milestone.description ? `Milestone policy/scope: ${review.milestone.description}` : null,
  ].filter((v): v is string => Boolean(v));

  const disputeContext =
    review.dispute || review.milestone.clientObjections.length > 0 || policyParts.length > 0
      ? {
          disputeId: review.dispute?.id,
          origin: review.dispute?.origin,
          ticketReason:
            review.submission?.rejectionReason ??
            review.milestone.clientObjections[0]?.reason ??
            null,
          policySummary: policyParts.join("\n") || null,
          objections: review.milestone.clientObjections.map((o) => ({
            reason: o.reason,
            createdAt: o.createdAt.toISOString(),
          })),
        }
      : null;

  let res: Awaited<ReturnType<typeof runAIReview>>;
  try {
    res = await runAIReview({
      criteria: criteria.map((c) => ({ id: c.id, text: c.text, kind: c.kind })),
      evidenceItems,
      submissionNotes: review.submission?.notes ?? null,
      disputeContext,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const createdAt = new Date().toISOString();
    const { report, reportHash } = buildCanonicalAIReport({
      reviewId: review.id,
      purpose: review.purpose,
      chainId: review.milestone.escrow.chainId,
      contract: review.milestone.escrow.contractAddress,
      chainEscrowId: review.milestone.escrow.onChainEscrowId?.toFixed(0) ?? null,
      milestoneIndex: review.milestone.index,
      inputs: {
        criteriaHash: keccak256Canonical(criteria),
        snapshotId: review.snapshotId,
        merkleRoot: review.snapshot?.merkleRoot ?? review.submission?.merkleRoot ?? null,
        manifestCid: review.submission?.manifestCid ?? null,
        itemShas: evidenceItems.map((e) => e.sha256),
      },
      requestedModel: review.requestedModel,
      servedModel: null,
      promptVersion: review.promptVersion,
      promptHash: "",
      status: "FAILED",
      output: null,
      error: errMsg,
      createdAt,
    });

    await withSystem("ai_review.fail", async (tx) => {
      await tx.aIReview.update({
        where: { id: review.id },
        data: {
          status: "FAILED",
          error: errMsg,
          report: report as unknown as Prisma.InputJsonValue,
          reportHash,
          completedAt: new Date(),
          latencyMs: Date.now() - start,
        },
      });
      await enqueue(
        tx,
        {
          aggregateType: "ai_review",
          aggregateId: review.id,
          eventType: "ai.review.completed",
          queue: QUEUES.MAINTENANCE,
          jobName: "ai.review.completed",
          dedupeKey: `ai.review.completed.${review.id}`,
          payload: { aiReviewId: review.id, status: "FAILED" },
        },
        { requestId: `ai_${review.id}`, actorType: "SYSTEM", actorId: "SYSTEM:ai-review" }
      );
    });
    return;
  }

  const createdAt = new Date().toISOString();
  const status = res.status === "OK" ? "COMPLETED" : res.status;
  const { report, reportHash } = buildCanonicalAIReport({
    reviewId: review.id,
    purpose: review.purpose,
    chainId: review.milestone.escrow.chainId,
    contract: review.milestone.escrow.contractAddress,
    chainEscrowId: review.milestone.escrow.onChainEscrowId?.toFixed(0) ?? null,
    milestoneIndex: review.milestone.index,
    inputs: {
      criteriaHash: keccak256Canonical(criteria),
      snapshotId: review.snapshotId,
      merkleRoot: review.snapshot?.merkleRoot ?? review.submission?.merkleRoot ?? null,
      manifestCid: review.submission?.manifestCid ?? null,
      itemShas: evidenceItems.map((e) => e.sha256),
    },
    requestedModel: res.requestedModel,
    servedModel: res.status === "OK" ? res.servedModel : null,
    promptVersion: res.promptVersion,
    promptHash: res.promptHash,
    status,
    output: res.status === "OK" ? res.output : null,
    error: res.status === "OK" ? null : res.reason,
    createdAt,
  });

  await withSystem("ai_review.complete", async (tx) => {
    await tx.aIReview.update({
      where: { id: review.id },
      data: {
        status,
        servedModel: res.status === "OK" ? res.servedModel : null,
        promptHash: res.promptHash,
        inputSha256: res.inputSha256,
        verdict: res.status === "OK" ? res.output.verdict : null,
        confidence: res.status === "OK" ? new Prisma.Decimal(res.output.confidence) : null,
        findings: res.status === "OK" ? (res.output.findings as unknown as Prisma.InputJsonValue) : undefined,
        unmetCriteria: res.status === "OK" ? (res.output.unmet_criteria as unknown as Prisma.InputJsonValue) : undefined,
        missingEvidence: res.status === "OK" ? (res.output.missing_evidence as unknown as Prisma.InputJsonValue) : undefined,
        contradictions: res.status === "OK" ? (res.output.contradictions as unknown as Prisma.InputJsonValue) : undefined,
        evidenceRefs: res.status === "OK" ? (res.output.evidence_refs as unknown as Prisma.InputJsonValue) : undefined,
        reasoning: res.status === "OK" ? res.output.reasoning : null,
        rawOutput: res.rawOutput as Prisma.InputJsonValue,
        validationErrors: res.status === "INVALID_OUTPUT" ? (res.issues as Prisma.InputJsonValue) : undefined,
        error: res.status === "OK" ? null : res.reason,
        usage: res.status === "OK" ? (res.usage as Prisma.InputJsonValue) : undefined,
        report: report as unknown as Prisma.InputJsonValue,
        reportHash,
        completedAt: new Date(),
        latencyMs: Date.now() - start,
      },
    });
  });
}
