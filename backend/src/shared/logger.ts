import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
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
