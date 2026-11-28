import { route } from "@/shared/http/route";
import { getIntentStatus } from "@/modules/blockchain";

export const GET = route(
  { auth: "session", org: "none", rateLimit: "read" },
  async ({ ctx, tx, params }) => getIntentStatus(ctx, tx, params.intentId)
);
