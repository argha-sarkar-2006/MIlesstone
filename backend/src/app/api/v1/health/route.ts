import { NextResponse } from "next/server";
import { withSystem } from "@/shared/db/context";
import { getRedis } from "@/shared/http/ratelimit";

export async function GET() {
  let dbOk = false;
  let redisOk = false;
  try {
    await withSystem("health.ping", (tx) => tx.$queryRaw`SELECT 1`);
    dbOk = true;
  } catch {
    dbOk = false;
  }
  try {
    const pong = await getRedis().ping();
    redisOk = pong === "PONG";
  } catch {
    redisOk = false;
  }
  const ok = dbOk && redisOk;
  return NextResponse.json(
    { ok: true, data: { ok, db: dbOk, redis: redisOk } },
    { status: ok ? 200 : 503 }
  );
}
