import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import type { PlatformRole, Prisma } from "@prisma/client";
import type { z } from "zod";
import { basePrisma } from "../db/prisma";
import { withTenant, type Ctx, type CtxScope, type Tx } from "../db/context";
import { resolveRequestId } from "../ids";
import { logger } from "../logger";
import { ApiError } from "./errors";
import { isAllowedOrigin } from "./cors";
import { errorResponse, okResponse } from "./envelope";
import { acquireIdempotency, completeIdempotency, releaseIdempotencyOnError } from "./idempotency";
import { checkRateLimit, type RateLimitClass } from "./ratelimit";

export type RouteAuthMode = "public" | "optionalSession" | "session" | "apiKey" | "sessionOrApiKey";
export type RouteOrgMode = "required" | "optional" | "fromResource" | "none";

export type RouteOptions<TInput extends z.ZodTypeAny | undefined = undefined> = {
  auth: RouteAuthMode;
  org?: RouteOrgMode;
  idempotent?: boolean;
  noTx?: boolean;
  permission?: string;
  rateLimit?: RateLimitClass;
  scope?: Exclude<CtxScope, "system">;
  requirePlatformRole?: PlatformRole;
  requireStepUp?: boolean;
  input?: TInput;
  status?: number;
  templatePath?: string;
};

type CookieEntry =
  | {
      kind: "set";
      name: string;
      value: string;
      options?: { httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; path?: string; maxAge?: number; expires?: Date };
    }
  | { kind: "delete"; name: string; path?: string };

export type RouteCookieJar = {
  set: (
    name: string,
    value: string,
    options?: { httpOnly?: boolean; sameSite?: "lax" | "strict" | "none"; secure?: boolean; path?: string; maxAge?: number; expires?: Date }
  ) => void;
  delete: (name: string, path?: string) => void;
};

type RouteContext = {
  params: Promise<Record<string, string>>;
};

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

function assertCsrfIfNeeded(req: NextRequest, isSessionAuth: boolean): void {
  if (!isSessionAuth) return;
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (origin && isAllowedOrigin(origin)) return;

  const sfs = req.headers.get("sec-fetch-site");
  if (sfs === "cross-site") {
    throw new ApiError("FORBIDDEN", "Cross-site mutation rejected");
  }
  const appUrl = process.env.APP_URL;
  if (origin && appUrl) {
    try {
      const expected = new URL(appUrl).origin;
      if (origin !== expected) {
        throw new ApiError("FORBIDDEN", "Origin mismatch");
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }
  }
}

async function authenticateRequest(req: NextRequest, mode: RouteAuthMode): Promise<{
  ctx: Omit<Ctx, "participantRole">;
  isSessionAuth: boolean;
  subjectKey: string;
}> {
  const requestId = resolveRequestId(req.headers.get("x-request-id"));
  if (mode === "public") {
    return {
      ctx: {
        requestId,
        actor: { type: "SYSTEM", actorId: "PUBLIC" },
        accountRole: "CLIENT",
        platformRoles: [],
        scope: "user",
      },
      isSessionAuth: false,
      subjectKey: getClientIp(req),
    };
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    if (mode === "session") {
      throw new ApiError("FORBIDDEN", "API keys are not allowed on this route");
    }
    const token = authHeader.slice(7).trim();
    const parts = token.split("_");
    if (parts.length < 4) {
      throw new ApiError("AUTH_REQUIRED", "Malformed API key");
    }
    const prefix = `${parts[0]}_${parts[1]}_${parts[2]}`;
    const secret = parts.slice(3).join("_");
    const pepper = process.env.API_KEY_PEPPER ?? "";
    const secretHash = createHmac("sha256", pepper).update(secret).digest("hex");

    const keyRow = await basePrisma.apiKey.findFirst({
      where: { prefix, secretHash, revokedAt: null },
      include: { createdBy: { select: { accountRole: true, disabledAt: true } } },
    });
    if (!keyRow || keyRow.createdBy.disabledAt || (keyRow.expiresAt && keyRow.expiresAt <= new Date())) {
      throw new ApiError("AUTH_REQUIRED", "Invalid or expired API key");
    }

    await basePrisma.apiKey.update({
      where: { id: keyRow.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      ctx: {
        requestId,
        actor: {
          type: "API_KEY",
          apiKeyId: keyRow.id,
          userId: keyRow.createdById,
        },
        accountRole: keyRow.createdBy.accountRole,
        platformRoles: [],
        scope: "api_key",
      },
      isSessionAuth: false,
      subjectKey: `apikey:${keyRow.id}`,
    };
  }

  if (mode === "apiKey") {
    throw new ApiError("AUTH_REQUIRED", "API key authentication required");
  }

  const cookieToken =
    req.cookies.get("__Secure-authjs.session-token")?.value ??
    req.cookies.get("authjs.session-token")?.value;

  if (!cookieToken) {
    if (mode === "optionalSession") {
      return {
        ctx: {
          requestId,
          actor: { type: "SYSTEM", actorId: "PUBLIC" },
          accountRole: "CLIENT",
          platformRoles: [],
          scope: "user",
        },
        isSessionAuth: false,
        subjectKey: getClientIp(req),
      };
    }
    throw new ApiError("AUTH_REQUIRED", "Authentication required");
  }

  const session = await basePrisma.session.findUnique({
    where: { sessionToken: cookieToken },
    include: {
      user: {
        include: {
          platformRoleGrants: { where: { status: "ACTIVE", revokedAt: null } },
        },
      },
    },
  });

  if (!session || session.expires <= new Date() || session.user.disabledAt) {
    if (mode === "optionalSession") {
      return {
        ctx: {
          requestId,
          actor: { type: "SYSTEM", actorId: "PUBLIC" },
          accountRole: "CLIENT",
          platformRoles: [],
          scope: "user",
        },
        isSessionAuth: false,
        subjectKey: getClientIp(req),
      };
    }
    throw new ApiError("AUTH_REQUIRED", "Session expired or invalid");
  }

  const platformRoles = session.user.platformRoleGrants.map((g) => g.role);

  return {
    ctx: {
      requestId,
      actor: { type: "USER", userId: session.userId },
      accountRole: session.user.accountRole,
      platformRoles,
      scope: "user",
    },
    isSessionAuth: true,
    subjectKey: `user:${session.userId}`,
  };
}

export function route<TInput extends z.ZodTypeAny | undefined = undefined>(
  options: RouteOptions<TInput>,
  handler: (args: {
    ctx: Ctx;
    tx: Tx;
    input: TInput extends z.ZodTypeAny ? z.infer<TInput> : undefined;
    params: Record<string, string>;
    req: NextRequest;
    resCookies: RouteCookieJar;
  }) => Promise<unknown>
) {
  return async (req: NextRequest, routeCtx: RouteContext) => {
    const requestId = resolveRequestId(req.headers.get("x-request-id"));
    let idempotencyRecordId: string | null = null;
    const cookieOps: CookieEntry[] = [];
    const resCookies: RouteCookieJar = {
      set: (name, value, cookieOpts) => {
        cookieOps.push({ kind: "set", name, value, options: cookieOpts });
      },
      delete: (name, path) => {
        cookieOps.push({ kind: "delete", name, path });
      },
    };

    try {
      const params = routeCtx?.params ? await routeCtx.params : {};
      const auth = await authenticateRequest(req, options.auth);
      assertCsrfIfNeeded(req, auth.isSessionAuth);

      if (options.rateLimit) {
        await checkRateLimit(options.rateLimit, auth.subjectKey);
      }

      let parsedInput: unknown = undefined;
      if (options.input) {
        const contentType = req.headers.get("content-type") ?? "";
        if (req.method !== "GET" && !contentType.includes("application/json")) {
          throw new ApiError("VALIDATION_FAILED", "Content-Type must be application/json");
        }
        let rawBody: unknown = {};
        if (req.method !== "GET") {
          const text = await req.text();
          if (text.length > 256 * 1024) {
            throw new ApiError("VALIDATION_FAILED", "Request body exceeds 256 KB");
          }
          try {
            rawBody = text ? JSON.parse(text) : {};
          } catch {
            throw new ApiError("VALIDATION_FAILED", "Invalid JSON body");
          }
        }
        const parsed = options.input.safeParse(rawBody);
        if (!parsed.success) {
          throw new ApiError("VALIDATION_FAILED", "Request validation failed", {
            details: { issues: parsed.error.issues },
          });
        }
        parsedInput = parsed.data;
      }

      const scope: CtxScope = options.scope ?? (auth.ctx.actor.type === "API_KEY" ? "api_key" : "user");
      if (options.requirePlatformRole && !auth.ctx.platformRoles.includes(options.requirePlatformRole)) {
        throw new ApiError("FORBIDDEN", `Requires active ${options.requirePlatformRole} role`);
      }

      if (options.requireStepUp) {
        if (auth.ctx.actor.type !== "USER") {
          throw new ApiError("STEP_UP_REQUIRED", "Fresh SIWE signature required");
        }
        const tenMinAgo = new Date(Date.now() - 10 * 60_000);
        const recentLink = await basePrisma.walletLink.findFirst({
          where: { userId: auth.ctx.actor.userId, verifiedAt: { gte: tenMinAgo } },
        });
        const recentSiwe = await basePrisma.siweNonce.findFirst({
          where: { userId: auth.ctx.actor.userId, usedAt: { gte: tenMinAgo } },
        });
        if (!recentLink && !recentSiwe) {
          throw new ApiError("STEP_UP_REQUIRED", "Fresh SIWE step-up verification (<= 10 min) required");
        }
      }

      const fullCtx: Ctx = {
        ...auth.ctx,
        requestId,
        scope,
        participantRole: null,
      };

      const isMutation = req.method === "POST" || req.method === "PATCH" || req.method === "DELETE";
      if (options.idempotent && isMutation) {
        const key = req.headers.get("idempotency-key") ?? "";
        const template = options.templatePath ?? req.nextUrl.pathname;
        const idempScope = `${auth.subjectKey}:${req.method}:${template}`;
        const acq = await acquireIdempotency({
          scope: idempScope,
          key,
          method: req.method,
          path: req.nextUrl.pathname,
          requestPayload: { params, body: parsedInput ?? null },
          requestId,
        });

        if (acq.kind === "REPLAY") {
          const replayed = acq.body as Record<string, unknown>;
          return new Response(JSON.stringify(replayed), {
            status: acq.status,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "X-Request-Id": requestId,
              "Idempotent-Replayed": "true",
            },
          });
        }
        idempotencyRecordId = acq.recordId;
      }

      const result =
        options.noTx && !options.idempotent
          ? await handler({
              ctx: fullCtx,
              tx: null as unknown as Tx,
              input: parsedInput as never,
              params,
              req,
              resCookies,
            })
          : await withTenant(fullCtx, async (tx) => {
              const data = await handler({
                ctx: fullCtx,
                tx,
                input: parsedInput as never,
                params,
                req,
                resCookies,
              });
              const status = options.status ?? 200;
              if (idempotencyRecordId) {
                await completeIdempotency(tx, idempotencyRecordId, status, {
                  ok: true,
                  data,
                  meta: { requestId },
                });
              }
              return data;
            });

      const status = options.status ?? 200;
      const paginated = result as { items?: unknown; nextCursor?: string | null } | null;
      const response =
        paginated &&
        typeof paginated === "object" &&
        "nextCursor" in paginated &&
        "items" in paginated
          ? okResponse(
              paginated.items,
              { requestId, nextCursor: paginated.nextCursor ?? null },
              status
            )
          : okResponse(result, { requestId }, status);

      for (const op of cookieOps) {
        if (op.kind === "set") {
          response.cookies.set(op.name, op.value, op.options);
        } else {
          response.cookies.set(op.name, "", { path: op.path ?? "/", maxAge: 0 });
        }
      }
      return response;
    } catch (err) {
      if (err instanceof ApiError) {
        if (idempotencyRecordId) {
          if (err.status >= 500) {
            await releaseIdempotencyOnError(idempotencyRecordId);
          } else {
            await basePrisma.idempotencyRecord
              .update({
                where: { id: idempotencyRecordId },
                data: {
                  status: "COMPLETED",
                  responseStatus: err.status,
                  responseBody: {
                    ok: false,
                    error: {
                      code: err.code,
                      message: err.message,
                      ...(err.details ? { details: err.details } : {}),
                      retryable: err.retryable,
                    },
                    meta: { requestId },
                  } as Prisma.InputJsonValue,
                },
              })
              .catch(() => {});
          }
        }
        return errorResponse(err, requestId);
      }

      logger.error({ err, requestId }, "Unhandled API error");
      if (idempotencyRecordId) {
        await releaseIdempotencyOnError(idempotencyRecordId).catch(() => {});
      }
      const message =
        process.env.NODE_ENV !== "production" && err instanceof Error
          ? err.message
          : "Internal server error";
      return errorResponse(new ApiError("INTERNAL", message), requestId);
    }
  };
}
