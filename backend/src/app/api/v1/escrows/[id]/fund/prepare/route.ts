import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareFundEscrow } from "@/modules/escrow";

const Input = z.object({ walletId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/escrows/[id]/fund/prepare" },
  async ({ ctx, tx, params, input }) => prepareFundEscrow(ctx, tx, params.id, input.walletId)
);
