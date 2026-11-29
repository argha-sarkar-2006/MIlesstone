import { route } from "@/shared/http/route";
import { getMe } from "@/modules/identity";

export const GET = route(
  { auth: "optionalSession", rateLimit: "read" },
  async ({ ctx, tx }) => {
    if (ctx.actor.type !== "USER") {
      return { authenticated: false, user: null };
    }
    return getMe(ctx, tx);
  }
);
