import { route } from "@/shared/http/route";
import { getAiReviewSummary } from "@/modules/dispute";

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getAiReviewSummary(ctx, tx, params.id)
);
