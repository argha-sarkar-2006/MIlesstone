import { route } from "@/shared/http/route";
import { getEscrowLiveChain } from "@/modules/escrow";

export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getEscrowLiveChain(ctx, tx, params.id)
);
