import { z } from "zod";
import { route } from "@/shared/http/route";
import { submitProviderMilestone } from "@/modules/settlement";

const SubmitInput = z.object({
  notes: z.string().max(4000).optional(),
  evidenceVersionIds: z.array(z.string().uuid()).max(20).optional(),
});

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", input: SubmitInput, templatePath: "/api/v1/milestones/[id]/provider/submit" },
  async ({ ctx, params, input }) => submitProviderMilestone(ctx, params.id, input)
);
