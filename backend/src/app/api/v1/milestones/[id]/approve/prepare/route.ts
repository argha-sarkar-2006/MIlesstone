import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareClientDecision } from "@/modules/escrow";

const Input = z.object({ walletId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/milestones/[id]/approve/prepare" },
  async ({ ctx, tx, params, input }) =>
    prepareClientDecision(ctx, tx, params.id, "APPROVE", { walletId: input.walletId })
);
