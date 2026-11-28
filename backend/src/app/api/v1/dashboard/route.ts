import { route } from "@/shared/http/route";
import { getDashboardIndex } from "@/modules/dashboard";

export const GET = route(
  { auth: "sessionOrApiKey", rateLimit: "read" },
  async ({ ctx, tx }) => getDashboardIndex(ctx, tx)
);
