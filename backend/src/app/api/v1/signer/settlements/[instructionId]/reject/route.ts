import { z } from "zod";
import { route } from "@/shared/http/route";
import { rejectSettlement } from "@/modules/settlement";

const Input = z.object({
  reasonCode: z.enum(["SIGNATURE", "ARITHMETIC", "EXPIRED", "PROCEDURAL", "EVIDENCE_MISMATCH"]),
  note: z.string().min(1).max(2000),
});

export const POST = route(
  { auth: "session", org: "none", scope: "signer", requirePlatformRole: "SETTLEMENT_SIGNER", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/signer/settlements/[instructionId]/reject" },
  async ({ ctx, tx, params, input }) => rejectSettlement(ctx, tx, params.instructionId, input)
);
