import { Prisma } from "@prisma/client";

export const UINT128_MAX = (1n << 128n) - 1n;
export const INT64_MAX = (1n << 63n) - 1n;

export function toBigIntAmount(value: bigint | number | string | Prisma.Decimal): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`Unsafe integer money value: ${value}`);
    return BigInt(value);
  }
  const str = typeof value === "string" ? value : value.toFixed(0);
  if (!/^-?\d+$/.test(str)) throw new Error(`Invalid integer money string: ${str}`);
  return BigInt(str);
}

export function toDecimal(value: bigint | string): Prisma.Decimal {
  return new Prisma.Decimal(typeof value === "bigint" ? value.toString() : value);
}

export function toMoneyString(value: bigint | string | Prisma.Decimal): string {
  return toBigIntAmount(value).toString();
}

/**
 * Converts an INR paise cap into wei using a declared fixed INR-per-ETH rate:
 * floor(maxAutoReleasePaise * 10^18 / (inrPerEthRate * 100))
 */
export function computeMaxAutoReleaseWei(
  maxAutoReleasePaise: bigint | number,
  inrPerEthRate: bigint | number | string
): bigint {
  const paise = BigInt(maxAutoReleasePaise);
  const rate = BigInt(inrPerEthRate);
  if (paise <= 0n || rate <= 0n) {
    throw new Error("maxAutoReleasePaise and inrPerEthRate must be positive");
  }
  return (paise * 10n ** 18n) / (rate * 100n);
}

export function assertUint128Positive(wei: bigint): void {
  if (wei <= 0n || wei > UINT128_MAX) {
    throw new Error(`Amount ${wei} out of uint128 > 0 bounds`);
  }
}
