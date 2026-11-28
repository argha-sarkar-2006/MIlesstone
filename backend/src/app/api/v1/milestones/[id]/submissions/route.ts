import { z } from "zod";
import { route } from "@/shared/http/route";
import { createMilestoneSubmission } from "@/modules/escrow";

const Input = z.object({
  notes: z.string().max(4000).optional(),
  evidenceVersionIds: z.array(z.string().uuid()).min(1).max(20),
});

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ tx, params }) =>
    tx.milestoneSubmission.findMany({
      where: { milestoneId: params.id },
      orderBy: { attempt: "desc" },
    })
);

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", input: Input, status: 201, templatePath: "/api/v1/milestones/[id]/submissions" },
  async ({ ctx, tx, params, input }) => createMilestoneSubmission(ctx, tx, params.id, input)
);
