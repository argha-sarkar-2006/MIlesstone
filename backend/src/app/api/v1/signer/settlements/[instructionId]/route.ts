import { route } from "@/shared/http/route";
import { getSignerSettlementDetail } from "@/modules/settlement";

export const GET = route(
  { auth: "session", org: "none", scope: "signer", requirePlatformRole: "SETTLEMENT_SIGNER", rateLimit: "read" },
  async ({ ctx, tx, params }) => getSignerSettlementDetail(ctx, tx, params.instructionId)
);
