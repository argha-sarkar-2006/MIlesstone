import { route } from "@/shared/http/route";
import { getEvidenceDownloadUrl } from "@/modules/evidence";

export const GET = route(
  { auth: "session", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params, req }) =>
    getEvidenceDownloadUrl(
      ctx,
      tx,
      params.versionId,
      req.nextUrl.searchParams.get("reason") ?? undefined
    )
);
