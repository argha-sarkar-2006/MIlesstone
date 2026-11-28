import { z } from "zod";
import { route } from "@/shared/http/route";
import { createCashfreeFundingOrder } from "@/modules/settlement";

const FundOrderInput = z.object({
  returnUrl: z.string().url().optional(),
  customerPhone: z.string().min(10).max(15).optional(),
});

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", input: FundOrderInput, templatePath: "/api/v1/escrows/[id]/provider/fund" },
  async ({ ctx, params, input }) => createCashfreeFundingOrder(ctx, params.id, input)
);
