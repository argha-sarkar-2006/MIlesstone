import canonicalizeFn from "canonicalize";
import { createHash } from "node:crypto";
import { keccak256, toBytes } from "viem";

const canonicalizeImpl = canonicalizeFn as unknown as (input: unknown) => string | undefined;

/** RFC 8785 has no BigInt; encode wei-style bigints as decimal strings (the API's own wire format). */
function normalizeBigInts(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(normalizeBigInts);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalizeBigInts(v)]));
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  const result = canonicalizeImpl(normalizeBigInts(value));
  if (result === undefined) {
    throw new Error("Value cannot be represented in RFC 8785 canonical JSON");
  }
  return result;
}

export function keccak256Canonical(value: unknown): `0x${string}` {
  return keccak256(toBytes(canonicalJson(value)));
}

export function sha256Hex(input: Buffer | Uint8Array | string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function sha256Bytes(input: Buffer | Uint8Array | string): Buffer {
  return createHash("sha256").update(input).digest();
}
