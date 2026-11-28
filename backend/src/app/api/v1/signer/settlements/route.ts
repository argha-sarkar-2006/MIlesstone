import { route } from "@/shared/http/route";
import { listSignerSettlements } from "@/modules/settlement";

export const GET = route(
  { auth: "session", org: "none", scope: "signer", requirePlatformRole: "SETTLEMENT_SIGNER", rateLimit: "read" },
  async ({ ctx, tx, req }) =>
    listSignerSettlements(ctx, tx, req.nextUrl.searchParams.get("status") ?? undefined)
);
