import { z } from "zod";
import { route } from "@/shared/http/route";
import { zTxHash } from "@/shared/http/schemas";
import { submitUserTx } from "@/modules/blockchain";

const Input = z.object({ txHash: zTxHash });

export const POST = route(
  { auth: "session", org: "none", idempotent: true, rateLimit: "chainSubmit", input: Input, templatePath: "/api/v1/chain/intents/[intentId]/submit" },
  async ({ ctx, tx, params, input }) =>
    submitUserTx(ctx, tx, params.intentId, input.txHash as `0x${string}`)
);
