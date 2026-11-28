import { route } from "@/shared/http/route";
import { getDisputeDetail } from "@/modules/dispute";

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getDisputeDetail(ctx, tx, params.id)
);
