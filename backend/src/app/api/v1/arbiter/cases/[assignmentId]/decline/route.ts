import { z } from "zod";
import { route } from "@/shared/http/route";
import { declineArbiterCase } from "@/modules/arbitration";

const Input = z.object({ reason: z.string().min(1).max(1000) });

export const POST = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/arbiter/cases/[assignmentId]/decline" },
  async ({ ctx, tx, params, input }) => declineArbiterCase(ctx, tx, params.assignmentId, input.reason)
);
