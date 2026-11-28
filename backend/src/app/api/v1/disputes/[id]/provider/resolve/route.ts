import { z } from "zod";
import { route } from "@/shared/http/route";
import { zWei } from "@/shared/http/schemas";
import { resolveProviderDispute } from "@/modules/settlement";

const ResolveInput = z.object({
  freelancerAmountPaise: zWei,
  resolutionSummary: z.string().min(2).max(2000),
});

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", input: ResolveInput, templatePath: "/api/v1/disputes/[id]/provider/resolve" },
  async ({ ctx, params, input }) =>
    resolveProviderDispute(ctx, params.id, {
      freelancerAmountPaise: input.freelancerAmountPaise,
      resolutionSummary: input.resolutionSummary,
    })
);
