import { z } from "zod";
import { route } from "@/shared/http/route";
import { decideProviderMilestone } from "@/modules/settlement";

const RevisionInput = z.object({
  reasonCode: z.string().min(1).max(64).optional(),
  reason: z.string().min(1).max(1000).optional(),
});

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", input: RevisionInput, templatePath: "/api/v1/milestones/[id]/provider/request-revision" },
  async ({ ctx, params, input }) => decideProviderMilestone(ctx, params.id, "REVISION", input)
);
