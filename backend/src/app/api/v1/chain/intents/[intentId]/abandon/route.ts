import { route } from "@/shared/http/route";
import { abandonUserTx } from "@/modules/blockchain";

export const POST = route(
  { auth: "session", org: "none", idempotent: true, rateLimit: "write", templatePath: "/api/v1/chain/intents/[intentId]/abandon" },
  async ({ ctx, tx, params }) => abandonUserTx(ctx, tx, params.intentId)
);
