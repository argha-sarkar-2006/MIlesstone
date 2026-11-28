import { route } from "@/shared/http/route";
import { acceptProviderEscrow } from "@/modules/settlement";

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", templatePath: "/api/v1/escrows/[id]/provider/accept" },
  async ({ ctx, params }) => acceptProviderEscrow(ctx, params.id)
);
