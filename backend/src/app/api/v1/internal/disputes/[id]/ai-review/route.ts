import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { enqueue } from "@/shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "@/shared/queue/names";

const Input = z.object({ reason: z.literal("RETRY") });

export const GET = route(
  { auth: "session", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", requireStepUp: true, rateLimit: "read" },
  async ({ tx, params }) =>
    tx.aIReview.findMany({ where: { disputeId: params.id }, orderBy: { attempt: "desc" } })
);

export const POST = route(
  { auth: "session", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", requireStepUp: true, idempotent: true, rateLimit: "aiRetrigger", input: Input, templatePath: "/api/v1/internal/disputes/[id]/ai-review" },
  async ({ ctx, tx, params }) => {
    const dispute = await tx.dispute.findUnique({ where: { id: params.id } });
    if (!dispute) throw new ApiError("NOT_FOUND", "Dispute not found");
    const last = await tx.aIReview.findFirst({
      where: { milestoneId: dispute.milestoneId, purpose: "DISPUTE_ASSESSMENT" },
      orderBy: { attempt: "desc" },
    });
    const nextAttempt = (last?.attempt ?? 0) + 1;
    const review = await tx.aIReview.create({
      data: {
        milestoneId: dispute.milestoneId,
        disputeId: dispute.id,
        snapshotId: last?.snapshotId ?? null,
        purpose: "DISPUTE_ASSESSMENT",
        attempt: nextAttempt,
        status: "QUEUED",
        requestedModel: process.env.AI_MODEL ?? "claude-opus-4-5",
        promptVersion: process.env.AI_PROMPT_VERSION ?? "review-v1",
      },
    });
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
      { requestId: ctx.requestId, actorType: "USER", actorId: ctx.actor.type === "USER" ? ctx.actor.userId : null }
    );
    return { aiReviewId: review.id, attempt: nextAttempt };
  }
);
