import { z } from "zod";
import { route } from "@/shared/http/route";
import { zSig65 } from "@/shared/http/schemas";
import { authorizeSettlement } from "@/modules/settlement";

const Input = z.object({ signature: zSig65 });

export const POST = route(
  { auth: "session", org: "none", scope: "signer", requirePlatformRole: "SETTLEMENT_SIGNER", requireStepUp: true, idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/signer/settlements/[instructionId]/authorize" },
  async ({ ctx, tx, params, input }) =>
    authorizeSettlement(ctx, tx, params.instructionId, input.signature as `0x${string}`)
);
