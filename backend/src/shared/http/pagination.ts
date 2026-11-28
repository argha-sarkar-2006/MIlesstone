import { ApiError } from "./errors";

export type CursorPayload = { c: string; i: string };

export function parseLimit(raw: string | null, fallback = 20): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new ApiError("VALIDATION_FAILED", "limit must be an integer between 1 and 100");
  }
  return n;
}

export function decodeCursor(raw: string | null): CursorPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as CursorPayload;
    if (!parsed.c || !parsed.i) throw new Error("invalid cursor");
    return parsed;
  } catch {
    throw new ApiError("VALIDATION_FAILED", "Invalid pagination cursor");
  }
}

export function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ c: row.createdAt.toISOString(), i: row.id })).toString(
    "base64url"
  );
}
