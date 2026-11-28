import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { buildOpenApiDocument } from "@/modules/openapi";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl?.origin && req.nextUrl.origin !== "null" ? req.nextUrl.origin : undefined;
  return NextResponse.json(buildOpenApiDocument(origin), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
