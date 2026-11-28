import { z } from "zod";
import { route } from "@/shared/http/route";
import { zSig65 } from "@/shared/http/schemas";
import { signArbitrationDecision } from "@/modules/arbitration";

const Input = z.object({ decisionId: z.string().uuid(), signature: zSig65 });

export const POST = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", requireStepUp: true, idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/arbiter/cases/[assignmentId]/decision/sign" },
  async ({ ctx, tx, params, input }) =>
    signArbitrationDecision(ctx, tx, params.assignmentId, {
      decisionId: input.decisionId,
      signature: input.signature as `0x${string}`,
    })
);
