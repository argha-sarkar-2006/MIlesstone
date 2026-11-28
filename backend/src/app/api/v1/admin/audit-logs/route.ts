import { route } from "@/shared/http/route";
import { decodeCursor, parseLimit } from "@/shared/http/pagination";
import { list as listAudit } from "@/modules/audit";

export const GET = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", rateLimit: "read" },
  async ({ tx, req }) =>
    listAudit(tx, {
      limit: parseLimit(req.nextUrl.searchParams.get("limit")),
      cursor: decodeCursor(req.nextUrl.searchParams.get("cursor")),
    })
);
