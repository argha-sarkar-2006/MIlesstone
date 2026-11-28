import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareEscrowAction } from "@/modules/escrow";

const Input = z.object({ walletId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/escrows/[id]/accept/prepare" },
  async ({ ctx, tx, params, input }) => prepareEscrowAction(ctx, tx, params.id, "ACCEPT", input.walletId)
);
