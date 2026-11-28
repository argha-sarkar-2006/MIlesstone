import { route } from "@/shared/http/route";
import { decodeCursor, parseLimit } from "@/shared/http/pagination";
import { listDisputes } from "@/modules/dispute";

export const GET = route(
  { auth: "session", org: "optional", rateLimit: "read" },
  async ({ ctx, tx, req }) => {
    const url = req.nextUrl;
    return listDisputes(ctx, tx, {
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: decodeCursor(url.searchParams.get("cursor")),
    });
  }
);
