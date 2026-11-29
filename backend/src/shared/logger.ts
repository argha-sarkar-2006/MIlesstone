import pino from "pino";

const VALID_LEVELS = new Set(["fatal", "error", "warn", "info", "debug", "trace", "silent"]);
const rawLevel = process.env.LOG_LEVEL?.trim().toLowerCase();
const level = rawLevel === "false" ? "silent" : rawLevel && VALID_LEVELS.has(rawLevel) ? rawLevel : "info";

export const logger = pino({
  level,
  redact: {
    paths: [
      "authorization",
      "cookie",
      "*.key",
      "*.secret",
      "*.secretCiphertext",
      "signature",
      "arbiterSignature",
      "presignedUrl",
      "*.token",
      "req.headers.authorization",
      "req.headers.cookie",
    ],
    censor: "[REDACTED]",
  },
});
