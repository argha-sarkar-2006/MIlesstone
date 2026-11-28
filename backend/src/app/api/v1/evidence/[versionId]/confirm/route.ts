import { route } from "@/shared/http/route";
import { confirmEvidenceUpload } from "@/modules/evidence";

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", templatePath: "/api/v1/evidence/[versionId]/confirm" },
  async ({ ctx, tx, params }) => confirmEvidenceUpload(ctx, tx, params.versionId)
);
