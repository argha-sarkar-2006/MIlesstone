import { route } from "@/shared/http/route";
import { listEscrowPayments } from "@/modules/payment";

export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => listEscrowPayments(ctx, tx, params.id)
);
