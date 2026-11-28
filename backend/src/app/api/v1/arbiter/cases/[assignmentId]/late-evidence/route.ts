import { z } from "zod";
import { route } from "@/shared/http/route";
import { approveLateEvidenceException } from "@/modules/arbitration";

const Input = z.object({ evidenceVersionId: z.string().uuid(), reason: z.string().min(1).max(2000) });

export const POST = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/arbiter/cases/[assignmentId]/late-evidence" },
  async ({ ctx, tx, params, input }) => approveLateEvidenceException(ctx, tx, params.assignmentId, input)
);
