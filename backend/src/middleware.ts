import { NextResponse, type NextRequest } from "next/server";
import { applyCorsHeaders } from "./shared/http/cors";

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 204 });
    applyCorsHeaders(res.headers, origin);
    return res;
  }
  const res = NextResponse.next();
  applyCorsHeaders(res.headers, origin);
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
