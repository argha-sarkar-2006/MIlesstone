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
  return NextResponse.json(
    {
      ok: true,
      data,
      meta: {
        requestId: meta.requestId,
        ...(meta.nextCursor !== undefined ? { nextCursor: meta.nextCursor } : {}),
      },
    },
    {
      status,
      headers: {
        "X-Request-Id": meta.requestId,
        ...headers,
      },
    }
  );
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
