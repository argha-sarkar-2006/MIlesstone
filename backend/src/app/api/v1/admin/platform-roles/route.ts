import { z } from "zod";
import { route } from "@/shared/http/route";
import { zAddress } from "@/shared/http/schemas";
import { proposePlatformRole } from "@/modules/identity";

const Input = z.object({
  userId: z.string().uuid(),
  role: z.enum(["ARBITER", "SETTLEMENT_SIGNER", "SUPER_ADMIN"]),
  walletAddress: zAddress.optional(),
  reason: z.string().max(500).optional(),
});

export const POST = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", requireStepUp: true, idempotent: true, rateLimit: "write", input: Input, status: 201 },
  async ({ ctx, tx, input }) => proposePlatformRole(ctx, tx, input)
);
