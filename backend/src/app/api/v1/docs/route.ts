import { NextResponse, type NextRequest } from "next/server";

export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/docs", req.url));
}
