const DEFAULT_ALLOWED_ORIGINS = [
  "https://m-ilesstone-vsaz.vercel.app",
  "https://m-ilesstone.vercel.app",
  "https://mileapp.nanosoftnep.com",
  "https://mileapi.nanosoftnep.com",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
];

function getAllowedOrigins(): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      set.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  const extra = process.env.CORS_ORIGINS?.trim();
  if (extra) {
    for (const raw of extra.split(",")) {
      const item = raw.trim();
      if (!item) continue;
      try {
        set.add(new URL(item).origin);
      } catch {
        set.add(item);
      }
    }
  }
  return set;
}

export function isAllowedOrigin(origin: string | null | undefined): origin is string {
  if (!origin) return false;
  return getAllowedOrigins().has(origin);
}

export function applyCorsHeaders(headers: Headers, origin: string | null | undefined): void {
  headers.append("Vary", "Origin");
  if (!isAllowedOrigin(origin)) return;
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Idempotency-Key, X-Request-Id"
  );
  headers.set("Access-Control-Max-Age", "86400");
}

export function setSessionCookie(
  resCookies: {
    set: (
      name: string,
      value: string,
      options?: {
        httpOnly?: boolean;
        sameSite?: "lax" | "strict" | "none";
        secure?: boolean;
        path?: string;
        expires?: Date;
      }
    ) => void;
  },
  sessionToken: string,
  expiresAt: string | Date
): void {
  const isSecure =
    (process.env.APP_URL ?? "").startsWith("https://") ||
    process.env.VERCEL === "1" ||
    process.env.NODE_ENV === "production";
  const cookieName = isSecure ? "__Secure-authjs.session-token" : "authjs.session-token";
  resCookies.set(cookieName, sessionToken, {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    path: "/",
    expires: new Date(expiresAt),
  });
}
