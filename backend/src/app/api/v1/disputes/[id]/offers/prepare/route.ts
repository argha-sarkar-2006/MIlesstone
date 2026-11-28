import { z } from "zod";
import { route } from "@/shared/http/route";
import { zWei } from "@/shared/http/schemas";
import { prepareProposeOffer } from "@/modules/dispute";

const Input = z.object({ walletId: z.string().uuid(), freelancerAmountWei: zWei });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/disputes/[id]/offers/prepare" },
  async ({ ctx, tx, params, input }) => prepareProposeOffer(ctx, tx, params.id, input)
);
