import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareClientDecision } from "@/modules/escrow";

const Input = z.object({
  walletId: z.string().uuid(),
  reasonCode: z.enum(["REV_SCOPE", "REV_QUALITY", "REV_INCOMPLETE", "REV_CRITERIA_UNMET", "REV_OTHER"]),
  reason: z.string().min(1).max(2000),
});

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/milestones/[id]/request-revision/prepare" },
  async ({ ctx, tx, params, input }) => prepareClientDecision(ctx, tx, params.id, "REVISION", input)
);
