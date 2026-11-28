import { randomBytes } from "node:crypto";
import { ulid } from "ulid";

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function newRequestId(): string {
  return `req_${ulid()}`;
}

export function resolveRequestId(inbound: string | null | undefined): string {
  if (inbound && REQUEST_ID_RE.test(inbound)) return inbound;
  return newRequestId();
}

export function newInviteToken(): string {
  return `mli_${randomBytes(32).toString("base64url")}`;
}

export function newApiKeySecret(): { keyId: string; secret: string; prefix: string; raw: string } {
  const keyId = randomBytes(6).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const envPrefix = process.env.APP_ENV === "production" ? "ml_live" : "ml_test";
  const prefix = `${envPrefix}_${keyId}`;
  return { keyId, secret, prefix, raw: `${prefix}_${secret}` };
}
