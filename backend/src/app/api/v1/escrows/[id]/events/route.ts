import { route } from "@/shared/http/route";
import { getEscrowTimeline } from "@/modules/escrow";

export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getEscrowTimeline(ctx, tx, params.id)
);
