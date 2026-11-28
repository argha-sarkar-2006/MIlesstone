import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { ok: false, error: { code: "NOT_FOUND", message: "No licensed payment provider configured", retryable: false } },
    { status: 404 }
  );
}
