import { route } from "@/shared/http/route";
import { listMyArbiterCases } from "@/modules/arbitration";

export const GET = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", rateLimit: "read" },
  async ({ ctx, tx, req }) =>
    listMyArbiterCases(ctx, tx, req.nextUrl.searchParams.get("status") ?? undefined)
);
