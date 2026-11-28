import { route } from "@/shared/http/route";
import { verifyCashfreeFundingOrder } from "@/modules/settlement";

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", templatePath: "/api/v1/escrows/[id]/provider/verify-funding" },
  async ({ ctx, params }) => verifyCashfreeFundingOrder(ctx, params.id)
);
