import { route } from "@/shared/http/route";
import { listMyWallets } from "@/modules/identity";

export const GET = route({ auth: "session", org: "none", rateLimit: "read" }, async ({ ctx, tx }) =>
  listMyWallets(ctx, tx)
);
