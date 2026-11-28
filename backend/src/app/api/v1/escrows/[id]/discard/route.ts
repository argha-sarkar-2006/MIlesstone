import { route } from "@/shared/http/route";
import { discardEscrow } from "@/modules/escrow";

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", templatePath: "/api/v1/escrows/[id]/discard" },
  async ({ ctx, tx, params }) => discardEscrow(ctx, tx, params.id)
);
