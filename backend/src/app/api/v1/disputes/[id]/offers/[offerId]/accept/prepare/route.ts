import { z } from "zod";
import { route } from "@/shared/http/route";
import { prepareAcceptOffer } from "@/modules/dispute";

const Input = z.object({ walletId: z.string().uuid() });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "chainPrepare", input: Input, templatePath: "/api/v1/disputes/[id]/offers/[offerId]/accept/prepare" },
  async ({ ctx, tx, params, input }) =>
    prepareAcceptOffer(ctx, tx, params.id, params.offerId, input.walletId)
);
