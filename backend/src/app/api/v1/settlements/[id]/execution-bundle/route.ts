import { route } from "@/shared/http/route";
import { getSettlementExecutionBundle } from "@/modules/settlement";

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getSettlementExecutionBundle(ctx, tx, params.id)
);
