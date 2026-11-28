import { route } from "@/shared/http/route";
import { getMyPayouts } from "@/modules/payment";

export const GET = route(
  { auth: "session", org: "none", rateLimit: "read" },
  async ({ ctx, tx }) => getMyPayouts(ctx, tx)
);
