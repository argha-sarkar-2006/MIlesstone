import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareWithdraw } from "@/modules/payment";

const Input = z.object({ walletId: z.string().uuid(), deploymentId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "none", idempotent: true, rateLimit: "chainPrepare", input: Input },
  async ({ ctx, tx, input }) => prepareWithdraw(ctx, tx, input)
);
