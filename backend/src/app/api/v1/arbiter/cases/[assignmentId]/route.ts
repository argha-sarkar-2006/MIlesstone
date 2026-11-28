import { route } from "@/shared/http/route";
import { getArbiterCaseDetail } from "@/modules/arbitration";

export const GET = route(
  { auth: "session", org: "none", scope: "arbiter", requirePlatformRole: "ARBITER", rateLimit: "read" },
  async ({ ctx, tx, params }) => getArbiterCaseDetail(ctx, tx, params.assignmentId)
);
