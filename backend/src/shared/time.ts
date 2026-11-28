export function fromChainUnix(seconds: bigint | number): Date {
  const sec = typeof seconds === "bigint" ? Number(seconds) : seconds;
  return new Date(sec * 1000);
}

export function toChainUnix(date: Date): bigint {
  return BigInt(Math.floor(date.getTime() / 1000));
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

export function midpointDate(start: Date, end: Date): Date {
  const midMs = start.getTime() + Math.floor((end.getTime() - start.getTime()) / 2);
  return new Date(midMs);
}

export function toIsoUtc(date: Date): string {
  return date.toISOString();
}
