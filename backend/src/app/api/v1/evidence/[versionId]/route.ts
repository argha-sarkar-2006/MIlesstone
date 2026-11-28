import { route } from "@/shared/http/route";
import { getEvidenceVersionMetadata } from "@/modules/evidence";

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getEvidenceVersionMetadata(ctx, tx, params.versionId)
);
