import { z } from "zod";
import { route } from "@/shared/http/route";
import { requestEvidenceUpload } from "@/modules/evidence";

const Input = z.object({
  target: z.union([
    z.object({ milestoneId: z.string().uuid() }),
    z.object({ disputeId: z.string().uuid() }),
  ]),
  evidenceId: z.string().uuid().optional(),
  filename: z.string().min(1).max(255),
  mime: z.string().min(1).max(128),
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
});

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "evidenceUpload", input: Input, status: 201 },
  async ({ ctx, tx, input }) => requestEvidenceUpload(ctx, tx, input)
);
