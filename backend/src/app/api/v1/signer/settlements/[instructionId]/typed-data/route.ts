import { route } from "@/shared/http/route";
import { getSignerTypedData } from "@/modules/settlement";

export const GET = route(
  { auth: "session", org: "none", scope: "signer", requirePlatformRole: "SETTLEMENT_SIGNER", rateLimit: "read" },
  async ({ ctx, tx, params }) => getSignerTypedData(ctx, tx, params.instructionId)
);
