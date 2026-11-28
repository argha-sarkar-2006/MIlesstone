import { route } from "@/shared/http/route";
import { decideProviderMilestone } from "@/modules/settlement";

export const POST = route(
  { auth: "session", org: "fromResource", noTx: true, rateLimit: "write", templatePath: "/api/v1/milestones/[id]/provider/approve" },
  async ({ ctx, params }) => decideProviderMilestone(ctx, params.id, "APPROVE", {})
);
