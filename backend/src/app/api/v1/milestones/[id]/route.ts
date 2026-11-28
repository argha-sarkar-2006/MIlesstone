import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { AcceptanceCriterionSchema } from "@/shared/http/schemas";
import { areCriteriaStructured } from "@/modules/escrow";

const PatchInput = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  acceptanceCriteria: z.array(AcceptanceCriterionSchema).min(1).max(20).optional(),
});

export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ tx, params }) => {
    const ms = await tx.milestone.findUnique({
      where: { id: params.id },
      include: { submissions: { orderBy: { attempt: "desc" } }, dispute: true },
    });
    if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
    return ms;
  }
);

export const PATCH = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", input: PatchInput, templatePath: "/api/v1/milestones/[id]" },
  async ({ tx, params, input }) => {
    const ms = await tx.milestone.findUnique({
      where: { id: params.id },
      include: { escrow: true },
    });
    if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
    if (ms.escrow.status !== "DRAFT") {
      throw new ApiError("INVALID_STATE", "Milestone terms are frozen after DRAFT");
    }
    return tx.milestone.update({
      where: { id: ms.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.acceptanceCriteria !== undefined
          ? {
              acceptanceCriteria: input.acceptanceCriteria,
              criteriaStructured: areCriteriaStructured(input.acceptanceCriteria),
            }
          : {}),
        version: { increment: 1 },
      },
    });
  }
);
