import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareSubmitProof } from "@/modules/escrow";

const Input = z.object({ submissionId: z.string().uuid(), walletId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/milestones/[id]/submit/prepare" },
  async ({ ctx, tx, params, input }) => prepareSubmitProof(ctx, tx, params.id, input)
);
