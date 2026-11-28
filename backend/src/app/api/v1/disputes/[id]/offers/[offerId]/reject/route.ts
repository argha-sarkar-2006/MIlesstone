import { z } from "zod";
import { route } from "@/shared/http/route";
import { rejectOfferOffchain } from "@/modules/dispute";

const Input = z.object({ note: z.string().max(1000).optional() }).optional();

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/disputes/[id]/offers/[offerId]/reject" },
  async ({ ctx, tx, params, input }) =>
    rejectOfferOffchain(ctx, tx, params.id, params.offerId, input?.note)
);
