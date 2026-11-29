import { Prisma } from "@prisma/client";
import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { AcceptanceCriterionSchema } from "@/shared/http/schemas";
import { keccak256Canonical } from "@/shared/canonical";
import { enqueue } from "@/shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "@/shared/queue/names";
import { getEvidenceBuffer, getEvidenceBucket } from "@/modules/evidence";
import {
  buildCanonicalAIReport,
  defaultAIModel,
  resolveAIProvider,
  runAIReview,
} from "@/modules/ai-review";

const Input = z
  .object({
    ticketReason: z.string().max(4000).optional(),
    policyNotes: z.string().max(4000).optional(),
    mode: z.enum(["auto", "sync", "async"]).optional().default("auto"),
    promptVersion: z.string().max(64).optional(),
  })
  .optional();

/** List AI review assessments (ticket vs. policy vs. evidence) for a dispute. */
export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ tx, params }) => {
    const dispute = await tx.dispute.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!dispute) throw new ApiError("NOT_FOUND", "Dispute not found");
    const reviews = await tx.aIReview.findMany({
      where: { disputeId: params.id },
      orderBy: { attempt: "desc" },
    });
    return {
      disputeId: params.id,
      provider: resolveAIProvider(),
      model: defaultAIModel(),
      promptVersion: process.env.AI_PROMPT_VERSION ?? "review-v2",
      reviews,
    };
  }
);

/**
 * Run or queue an AI dispute assessment comparing the raised dispute ticket,
 * escrow/milestone policy & acceptance criteria, and verified evidence.
 */
export const POST = route(
  {
    auth: "sessionOrApiKey",
    org: "fromResource",
    idempotent: true,
    rateLimit: "aiRetrigger",
    input: Input,
    templatePath: "/api/v1/disputes/[id]/ai-review",
  },
  async ({ ctx, tx, params, input }) => {
    const dispute = await tx.dispute.findUnique({
      where: { id: params.id },
      include: {
        milestone: {
          include: {
            escrow: true,
            clientObjections: { orderBy: { createdAt: "desc" }, take: 5 },
            submissions: { orderBy: { attempt: "desc" }, take: 1 },
          },
        },
        evidenceSnapshots: {
          orderBy: { version: "desc" },
          take: 1,
          include: { items: { include: { evidenceVersion: true } } },
        },
      },
    });
    if (!dispute) throw new ApiError("NOT_FOUND", "Dispute not found");

    const last = await tx.aIReview.findFirst({
      where: { milestoneId: dispute.milestoneId, purpose: "DISPUTE_ASSESSMENT" },
      orderBy: { attempt: "desc" },
    });
    const nextAttempt = (last?.attempt ?? 0) + 1;
    const requestedModel = defaultAIModel();
    const promptVersion = input?.promptVersion ?? process.env.AI_PROMPT_VERSION ?? "review-v2";
    const snapshot = dispute.evidenceSnapshots[0] ?? null;
    const latestSubmission = dispute.milestone.submissions[0] ?? null;

    const mode = input?.mode ?? "auto";
    const canRunSync =
      mode === "sync" || (mode === "auto" && resolveAIProvider() === "qwen" && Boolean(process.env.QWEN_API_KEY?.trim()));

    const review = await tx.aIReview.create({
      data: {
        milestoneId: dispute.milestoneId,
        disputeId: dispute.id,
        submissionId: latestSubmission?.id ?? null,
        snapshotId: snapshot?.id ?? last?.snapshotId ?? null,
        purpose: "DISPUTE_ASSESSMENT",
        attempt: nextAttempt,
        status: canRunSync ? "RUNNING" : "QUEUED",
        startedAt: canRunSync ? new Date() : null,
        requestedModel,
        promptVersion,
      },
    });

    if (!canRunSync) {
      await enqueue(
        tx,
        {
          aggregateType: "ai_review",
          aggregateId: review.id,
          eventType: "ai.disputeReview",
          queue: QUEUES.AI_REVIEW,
          jobName: JOB_NAMES.AI_DISPUTE_REVIEW,
          dedupeKey: DedupeKeys.aiDisputeReview(review.id),
          payload: { aiReviewId: review.id },
        },
        {
          requestId: ctx.requestId,
          actorType: ctx.actor.type,
          actorId: ctx.actor.type === "USER" ? ctx.actor.userId : null,
        }
      );
      return {
        aiReviewId: review.id,
        attempt: nextAttempt,
        mode: "async",
        status: "QUEUED",
        provider: resolveAIProvider(),
        requestedModel,
        promptVersion,
      };
    }

    const start = Date.now();
    const criteria = AcceptanceCriterionSchema.array().parse(dispute.milestone.acceptanceCriteria);
    const versions = snapshot?.items.length
      ? snapshot.items.map((i) => i.evidenceVersion)
      : await tx.evidenceVersion.findMany({
          where: { status: "VERIFIED", evidence: { milestoneId: dispute.milestoneId } },
        });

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
      input?.policyNotes?.trim() ? `Submitted policy notes: ${input.policyNotes.trim()}` : null,
      dispute.milestone.escrow.description ? `Escrow policy/scope: ${dispute.milestone.escrow.description}` : null,
      dispute.milestone.description ? `Milestone policy/scope: ${dispute.milestone.description}` : null,
    ].filter((v): v is string => Boolean(v));

    const res = await runAIReview({
      criteria: criteria.map((c) => ({ id: c.id, text: c.text, kind: c.kind })),
      evidenceItems,
      submissionNotes: latestSubmission?.notes ?? null,
      disputeContext: {
        disputeId: dispute.id,
        origin: dispute.origin,
        ticketReason:
          input?.ticketReason?.trim() ??
          latestSubmission?.rejectionReason ??
          dispute.milestone.clientObjections[0]?.reason ??
          null,
        policySummary: policyParts.join("\n") || null,
        objections: dispute.milestone.clientObjections.map((o) => ({
          reason: o.reason,
          createdAt: o.createdAt.toISOString(),
        })),
      },
    });

    const status = res.status === "OK" ? "COMPLETED" : res.status;
    const { report, reportHash } = buildCanonicalAIReport({
      reviewId: review.id,
      purpose: review.purpose,
      chainId: dispute.milestone.escrow.chainId,
      contract: dispute.milestone.escrow.contractAddress,
      chainEscrowId: dispute.milestone.escrow.onChainEscrowId?.toFixed(0) ?? null,
      milestoneIndex: dispute.milestone.index,
      inputs: {
        criteriaHash: keccak256Canonical(criteria),
        snapshotId: snapshot?.id ?? null,
        merkleRoot: snapshot?.merkleRoot ?? latestSubmission?.merkleRoot ?? null,
        manifestCid: latestSubmission?.manifestCid ?? null,
        itemShas: evidenceItems.map((e) => e.sha256),
      },
      requestedModel: res.requestedModel,
      servedModel: res.status === "OK" ? res.servedModel : null,
      promptVersion: res.promptVersion,
      promptHash: res.promptHash,
      status,
      output: res.status === "OK" ? res.output : null,
      error: res.status === "OK" ? null : res.reason,
      createdAt: new Date().toISOString(),
    });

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

    return {
      aiReviewId: review.id,
      attempt: nextAttempt,
      mode: "sync",
      provider: resolveAIProvider(),
      requestedModel: res.requestedModel,
      servedModel: res.status === "OK" ? res.servedModel : null,
      promptVersion: res.promptVersion,
      status,
      verdict: res.status === "OK" ? res.output.verdict : null,
      confidence: res.status === "OK" ? res.output.confidence : null,
      output: res.status === "OK" ? res.output : null,
      error: res.status === "OK" ? null : res.reason,
      reportHash,
    };
  }
);
