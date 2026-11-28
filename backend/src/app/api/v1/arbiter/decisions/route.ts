import { route } from "@/shared/http/route";
import { listMyArbiterDecisions } from "@/modules/arbitration";

export const GET = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", rateLimit: "read" },
  async ({ ctx, tx }) => listMyArbiterDecisions(ctx, tx)
);
