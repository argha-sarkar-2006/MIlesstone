import { route } from "@/shared/http/route";
import { getMe } from "@/modules/identity";

export const GET = route({ auth: "session", org: "none", rateLimit: "read" }, async ({ ctx, tx }) =>
  getMe(ctx, tx)
);
