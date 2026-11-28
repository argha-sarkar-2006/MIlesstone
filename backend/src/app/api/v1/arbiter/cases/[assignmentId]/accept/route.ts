import { z } from "zod";
import { route } from "@/shared/http/route";
import { acceptArbiterCase } from "@/modules/arbitration";

const Input = z.object({
  conflict: z.object({
    hasConflict: z.boolean(),
    statement: z.string().min(1).max(2000),
  }),
});

export const POST = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/arbiter/cases/[assignmentId]/accept" },
  async ({ ctx, tx, params, input }) => acceptArbiterCase(ctx, tx, params.assignmentId, input.conflict)
);
