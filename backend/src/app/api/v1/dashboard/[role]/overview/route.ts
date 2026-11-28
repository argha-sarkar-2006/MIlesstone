import { route } from "@/shared/http/route";
import { getDashboardOverview } from "@/modules/dashboard";

export const GET = route(
  { auth: "sessionOrApiKey", rateLimit: "read" },
  async ({ ctx, tx, params }) => getDashboardOverview(ctx, tx, params.role)
);
