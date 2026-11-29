import Redis from "ioredis";
import { ApiError } from "./errors";

export type RateLimitClass =
  | "public"
  | "auth"
  | "read"
  | "write"
  | "chainPrepare"
  | "chainSubmit"
  | "evidenceUpload"
  | "disputeGriefing"
  | "aiRetrigger"
  | "webhookOps";

const LIMITS: Record<RateLimitClass, { max: number; windowSec: number }> = {
  public: { max: 30, windowSec: 60 },
  auth: { max: 20, windowSec: 3600 },
  read: { max: 300, windowSec: 60 },
  write: { max: 60, windowSec: 60 },
  chainPrepare: { max: 20, windowSec: 60 },
  chainSubmit: { max: 30, windowSec: 60 },
  evidenceUpload: { max: 30, windowSec: 3600 },
  disputeGriefing: { max: 4, windowSec: 86400 },
  aiRetrigger: { max: 3, windowSec: 3600 },
  webhookOps: { max: 10, windowSec: 60 },
};

let redisClient: Redis | null = null;

export function getRedis(): Redis {
  if (!redisClient) {
    const url = process.env.REDIS_URL;
    if (!url) {
      throw new Error("REDIS_URL is required; configure a managed Redis instance for this deployment");
    }
    redisClient = new Redis(url, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
      // Serverless instances must not keep retrying a missing local Redis
      // service after a request has finished.
      retryStrategy: () => null,
    });
    // ioredis emits errors independently of awaited commands. Handle that
    // event so a transient dependency failure is returned by the route rather
    // than logged as an unhandled EventEmitter error.
    redisClient.on("error", () => {});
  }
  return redisClient;
}

const memoryWindows = new Map<string, number[]>();

function checkMemoryRateLimit(cls: RateLimitClass, subject: string): void {
  const cfg = LIMITS[cls];
  const key = `rl:${cls}:${subject}`;
  const now = Date.now();
  const windowStart = now - cfg.windowSec * 1000;
  const recent = (memoryWindows.get(key) ?? []).filter((ts) => ts > windowStart);
  recent.push(now);
  memoryWindows.set(key, recent);
  if (recent.length > cfg.max) {
    throw new ApiError("RATE_LIMITED", "Too many requests", {
      details: { retryAfterSec: cfg.windowSec },
    });
  }
}

export async function checkRateLimit(cls: RateLimitClass, subject: string): Promise<void> {
  if (!process.env.REDIS_URL) {
    if (process.env.RATE_LIMIT_FAIL_CLOSED === "true") {
      throw new ApiError("DEPENDENCY_UNAVAILABLE", "Rate-limit service is unavailable", {
        retryable: true,
      });
    }
    checkMemoryRateLimit(cls, subject);
    return;
  }

  const cfg = LIMITS[cls];
  const key = `rl:${cls}:${subject}`;
  const now = Date.now();
  const windowStart = now - cfg.windowSec * 1000;
  try {
    const redis = getRedis();
    const multi = redis.multi();
    multi.zremrangebyscore(key, 0, windowStart);
    multi.zadd(key, now, `${now}:${Math.random()}`);
    multi.zcard(key);
    multi.expire(key, cfg.windowSec + 1);
    const res = await multi.exec();
    const count = Number(res?.[2]?.[1] ?? 0);
    if (count > cfg.max) {
      throw new ApiError("RATE_LIMITED", "Too many requests", {
        details: { retryAfterSec: cfg.windowSec },
      });
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (process.env.RATE_LIMIT_FAIL_CLOSED === "true") {
      throw new ApiError("DEPENDENCY_UNAVAILABLE", "Rate-limit service is unavailable", {
        retryable: true,
      });
    }
    checkMemoryRateLimit(cls, subject);
  }
}
