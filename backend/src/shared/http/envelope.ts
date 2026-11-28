import { NextResponse } from "next/server";
import { ApiError } from "./errors";

export type SuccessEnvelope<T> = {
  ok: true;
  data: T;
  meta: {
    requestId: string;
    nextCursor?: string | null;
  };
};

export type ErrorEnvelope = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    retryable: boolean;
  };
  meta: {
    requestId: string;
  };
};

export function okResponse<T>(
  data: T,
  meta: { requestId: string; nextCursor?: string | null },
  status = 200,
  headers?: Record<string, string>
): NextResponse<SuccessEnvelope<T>> {
  // Prisma BigInt columns (chain ids, block numbers, wei) would make NextResponse.json throw;
  // the API's wire format for those is a decimal string.
  const body = JSON.stringify(
    {
      ok: true,
      data,
      meta: {
        requestId: meta.requestId,
        ...(meta.nextCursor !== undefined ? { nextCursor: meta.nextCursor } : {}),
      },
    },
    (_key, value) => (typeof value === "bigint" ? value.toString() : value)
  );
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "application/json",
      "X-Request-Id": meta.requestId,
      ...headers,
    },
  }) as NextResponse<SuccessEnvelope<T>>;
}

export function errorResponse(
  err: ApiError,
  requestId: string,
  headers?: Record<string, string>
): NextResponse<ErrorEnvelope> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        retryable: err.retryable,
      },
      meta: { requestId },
    },
    {
      status: err.status,
      headers: {
        "X-Request-Id": requestId,
        ...headers,
      },
    }
  );
}
