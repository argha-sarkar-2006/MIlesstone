import { z } from "zod";
import { route } from "@/shared/http/route";
import { acceptEscrowTerms } from "@/modules/escrow";

const Input = z.object({
  termsHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
  version: z.number().int().nonnegative(),
});

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/escrows/[id]/terms/accept" },
  async ({ ctx, tx, params, input }) =>
    acceptEscrowTerms(ctx, tx, params.id, {
      termsHash: input.termsHash as `0x${string}` | undefined,
      version: input.version,
    })
);
