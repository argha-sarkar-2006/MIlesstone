import { route } from "@/shared/http/route";
import { decodeCursor, parseLimit } from "@/shared/http/pagination";
import { listMyNotifications } from "@/modules/notification";

export const GET = route(
  { auth: "session", org: "none", rateLimit: "read" },
  async ({ ctx, tx, req }) =>
    listMyNotifications(ctx, tx, {
      limit: parseLimit(req.nextUrl.searchParams.get("limit")),
      cursor: decodeCursor(req.nextUrl.searchParams.get("cursor")),
    })
);
