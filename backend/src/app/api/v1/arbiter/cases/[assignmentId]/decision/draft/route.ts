import { z } from "zod";
import { route } from "@/shared/http/route";
import { zWei } from "@/shared/http/schemas";
import { draftArbitrationDecision } from "@/modules/arbitration";

const Input = z.object({
  freelancerAmountWei: zWei,
  reasonCodes: z.array(z.string()).min(1),
  reasoning: z.string().min(10).max(16_000),
});

export const POST = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/arbiter/cases/[assignmentId]/decision/draft" },
  async ({ ctx, tx, params, input }) => draftArbitrationDecision(ctx, tx, params.assignmentId, input)
);
