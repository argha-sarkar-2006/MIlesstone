import { route } from "@/shared/http/route";
import { getDashboardPage } from "@/modules/dashboard";

export const GET = route(
  { auth: "sessionOrApiKey", rateLimit: "read" },
  async ({ ctx, tx, params }) => getDashboardPage(ctx, tx, params.role, params.page)
);
