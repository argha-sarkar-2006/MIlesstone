import { z } from "zod";

export type ProcessRole = "web" | "core" | "ai";

const boolStr = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["local", "staging", "demo", "production"]).default("local"),
  DATABASE_URL: z.string().min(1),
  // Redis is mandatory outside local development. Never fall back to localhost
  // in a deployed serverless runtime: it creates noisy connection retries and
  // leaves rate limiting unavailable.
  REDIS_URL: z.string().url(),
  SENTRY_DSN: z.string().optional().default(""),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  S3_ENDPOINT: z.string().min(1).default("http://localhost:9000"),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_BUCKET: z.string().min(1).default("ml-evidence-local"),
  S3_FORCE_PATH_STYLE: boolStr.default("true"),
  DEMO_MODE: boolStr.default("true"),
});

const chainSharedSchema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_DOMAIN: z.string().min(1).default("localhost:3000"),
  CHAIN_ID: z.coerce.number().int().positive().default(31337),
  ESCROW_CONTRACT_ADDRESS: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .default("0x5FbDB2315678afecb367f032d93F642f64180aa3"),
  // Split deployment: DisputeResolver (EIP-712 verifyingContract) and EvidenceRegistry.
  // Empty values (as in .env.example) count as unset.
  DISPUTE_RESOLVER_ADDRESS: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional()
  ),
  EVIDENCE_REGISTRY_ADDRESS: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional()
  ),
  // INR rail notarization: evidence anchors + dispute records for Cashfree escrows.
  CASE_REGISTRY_ADDRESS: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional()
  ),
  RULING_TTL_SECONDS: z.coerce.number().int().positive().default(1800),
  MIN_SIGNER_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  APPEALS_ENABLED: boolStr.default("false"),
  WEBHOOK_SECRET_ENC_KEY: z.string().min(1),
});

const cashfreeSharedSchema = z.object({
  CASHFREE_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  CASHFREE_CLIENT_ID: z.string().optional().default(""),
  CASHFREE_CLIENT_SECRET: z.string().optional().default(""),
  CASHFREE_PG_CLIENT_ID: z.string().optional().default(""),
  CASHFREE_PG_CLIENT_SECRET: z.string().optional().default(""),
  CASHFREE_PAYOUT_CLIENT_ID: z.string().optional().default(""),
  CASHFREE_PAYOUT_CLIENT_SECRET: z.string().optional().default(""),
  CASHFREE_WEBHOOK_SECRET: z.string().optional().default(""),
  CASHFREE_PG_API_VERSION: z.string().default("2025-01-01"),
  CASHFREE_PAYOUT_API_VERSION: z.string().default("2024-01-01"),
});

export const webEnvSchema = baseSchema
  .merge(chainSharedSchema)
  .merge(cashfreeSharedSchema)
  .extend({
    DIRECT_DATABASE_URL: z.string().optional(),
    AUTH_SECRET: z.string().min(16),
    AUTH_TRUST_HOST: boolStr.default("true"),
    API_KEY_PEPPER: z.string().min(16),
    EMAIL_SERVER: z.string().min(1).default("smtp://localhost:1025"),
    EMAIL_FROM: z.string().email().default("noreply@milestonelock.local"),
    RPC_URL_READ: z.string().url().default("http://127.0.0.1:8545"),
    CHAIN_INTENT_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    SUBMIT_SAFETY_MARGIN_SECONDS: z.coerce.number().int().nonnegative().default(30),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    EVIDENCE_MAX_BYTES: z.coerce.number().int().positive().default(26_214_400),
    EVIDENCE_ALLOWED_MIME: z
      .string()
      .default(
        "application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,application/json,text/csv,application/zip"
      ),
    INVITE_TTL_SECONDS: z.coerce.number().int().positive().default(1800),
    ALLOW_OPEN_INVITES: boolStr.default("false"),
    IDEMPOTENCY_TTL_HOURS: z.coerce.number().int().positive().default(24),
    NEXT_PUBLIC_CHAIN_ID: z.coerce.number().int().positive().default(31337),
    NEXT_PUBLIC_ESCROW_CONTRACT_ADDRESS: z
      .string()
      .regex(/^0x[0-9a-fA-F]{40}$/)
      .optional(),
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: z.string().optional().default(""),
    NEXT_PUBLIC_APP_ENV: z.string().optional().default("local"),
  });

export const coreEnvSchema = baseSchema
  .merge(chainSharedSchema)
  .merge(cashfreeSharedSchema)
  .extend({
    EMAIL_SERVER: z.string().min(1).default("smtp://localhost:1025"),
    EMAIL_FROM: z.string().email().default("noreply@milestonelock.local"),
    NOTIFICATION_EMAIL_ENABLED: boolStr.default("false"),
    ESCROW_DEPLOY_BLOCK: z.coerce.bigint().nonnegative().default(0n),
    RPC_URL: z.string().url().default("http://127.0.0.1:8545"),
    RPC_URL_FALLBACK: z.string().optional().default(""),
    CHAIN_CONFIRMATIONS: z.coerce.number().int().nonnegative().default(0),
    INDEXER_POLL_MS: z.coerce.number().int().positive().default(1000),
    INDEXER_MAX_BLOCK_RANGE: z.coerce.number().int().positive().default(500),
    AUTOMATION_RELAYER_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
    EVIDENCE_ANCHOR_RELAYER_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
    RELAYER_MIN_BALANCE_WEI: z.string().default("50000000000000000"),
    TX_STUCK_AFTER_SECONDS: z.coerce.number().int().positive().default(180),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    EVIDENCE_MAX_BYTES: z.coerce.number().int().positive().default(26_214_400),
    EVIDENCE_ALLOWED_MIME: z
      .string()
      .default(
        "application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,application/json,text/csv,application/zip"
      ),
    MALWARE_SCAN_MODE: z.enum(["clamd", "stub"]).default("stub"),
    CLAMAV_HOST: z.string().default("localhost"),
    CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
    PINATA_ENABLED: boolStr.default("false"),
    PINATA_JWT: z.string().optional().default(""),
    AI_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
    AUTO_RESOLVE_ENABLED: boolStr.default("false"),
    AUTO_RESOLVE_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.95),
    AUTO_RESOLVE_MAX_PAISE: z.coerce.number().int().positive().default(500_000),
    DEMO_INR_PER_ETH: z.coerce.number().int().positive().default(300_000),
    CLIENT_SILENCE_ESCALATION_SECONDS: z.coerce.number().int().positive().default(60),
    EVIDENCE_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    ARBITER_ACCEPT_SLA_SECONDS: z.coerce.number().int().positive().default(120),
    ARBITER_RULING_SLA_SECONDS: z.coerce.number().int().positive().default(600),
    SIGNER_PRIMARY_SLA_SECONDS: z.coerce.number().int().positive().default(120),
    SIGNER_BACKUP_SLA_SECONDS: z.coerce.number().int().positive().default(120),
    PAUSE_GRACE_SECONDS: z.coerce.number().int().nonnegative().default(120),
    BULL_BOARD_USER: z.string().optional().default("admin"),
    BULL_BOARD_PASS: z.string().optional().default(""),
  });

export const aiEnvSchema = baseSchema.extend({
  S3_READONLY_ACCESS_KEY_ID: z.string().min(1),
  S3_READONLY_SECRET_ACCESS_KEY: z.string().min(1),
  AI_PROVIDER: z.enum(["qwen", "anthropic"]).default("qwen"),
  QWEN_API_KEY: z.string().optional().default(""),
  QWEN_BASE_URL: z.string().url().default("https://dashscope-intl.aliyuncs.com/compatible-mode/v1"),
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  AI_MODEL: z.string().default("claude-opus-4-5"),
  AI_PROMPT_VERSION: z.string().default("review-v1"),
  AI_EFFORT: z.enum(["low", "medium", "high"]).default("high"),
  AI_FALLBACK_ENABLED: boolStr.default("true"),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
});

const FORBIDDEN_BY_ROLE: Record<ProcessRole, string[]> = {
  web: ["AUTOMATION_RELAYER_KEY", "EVIDENCE_ANCHOR_RELAYER_KEY", "ANTHROPIC_API_KEY"],
  core: ["ANTHROPIC_API_KEY", "QWEN_API_KEY"],
  ai: [
    "RPC_URL",
    "RPC_URL_FALLBACK",
    "RPC_URL_READ",
    "AUTOMATION_RELAYER_KEY",
    "EVIDENCE_ANCHOR_RELAYER_KEY",
    "WEBHOOK_SECRET_ENC_KEY",
    "CASHFREE_CLIENT_ID",
    "CASHFREE_CLIENT_SECRET",
    "CASHFREE_PG_CLIENT_ID",
    "CASHFREE_PG_CLIENT_SECRET",
    "CASHFREE_PAYOUT_CLIENT_ID",
    "CASHFREE_PAYOUT_CLIENT_SECRET",
    "CASHFREE_WEBHOOK_SECRET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
  ],
};

function assertNoForbiddenVars(role: ProcessRole, raw: Record<string, string | undefined>): void {
  for (const key of FORBIDDEN_BY_ROLE[role]) {
    if (raw[key] !== undefined && raw[key] !== "") {
      throw new Error(`Process role '${role}' must NOT have forbidden env variable '${key}' set.`);
    }
  }
}

function assertDbRole(role: ProcessRole, dbUrl: string, appEnv: string): void {
  if (appEnv === "local" && process.env.VITEST) return;
  try {
    const u = new URL(dbUrl);
    if (role === "ai" && u.username !== "ml_ai") {
      throw new Error(`worker --role=ai must connect to PostgreSQL as user 'ml_ai', got '${u.username}'`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("ml_ai")) throw err;
  }
}

export type WebEnv = z.infer<typeof webEnvSchema>;
export type CoreEnv = z.infer<typeof coreEnvSchema>;
export type AiEnv = z.infer<typeof aiEnvSchema>;

export function parseEnvForRole<R extends ProcessRole>(
  role: R,
  raw: Record<string, string | undefined> = process.env
): R extends "web" ? WebEnv : R extends "core" ? CoreEnv : AiEnv {
  assertNoForbiddenVars(role, raw);
  if (role === "core") {
    const parsed = coreEnvSchema.parse(raw);
    if (parsed.APP_ENV === "production" && parsed.MALWARE_SCAN_MODE === "stub") {
      throw new Error("APP_ENV=production refuses MALWARE_SCAN_MODE=stub");
    }
    if (
      parsed.AUTOMATION_RELAYER_KEY.toLowerCase() ===
      parsed.EVIDENCE_ANCHOR_RELAYER_KEY.toLowerCase()
    ) {
      throw new Error("AUTOMATION_RELAYER_KEY and EVIDENCE_ANCHOR_RELAYER_KEY must be distinct keys");
    }
    return parsed as never;
  }
  if (role === "ai") {
    const parsed = aiEnvSchema.parse(raw);
    assertDbRole("ai", parsed.DATABASE_URL, parsed.APP_ENV);
    return parsed as never;
  }
  const parsed = webEnvSchema.parse(raw);
  return parsed as never;
}

let cachedWebEnv: WebEnv | null = null;
export function getWebEnv(): WebEnv {
  if (!cachedWebEnv) cachedWebEnv = parseEnvForRole("web");
  return cachedWebEnv;
}

let cachedCoreEnv: CoreEnv | null = null;
export function getCoreEnv(): CoreEnv {
  if (!cachedCoreEnv) cachedCoreEnv = parseEnvForRole("core");
  return cachedCoreEnv;
}

let cachedAiEnv: AiEnv | null = null;
export function getAiEnv(): AiEnv {
  if (!cachedAiEnv) cachedAiEnv = parseEnvForRole("ai");
  return cachedAiEnv;
}
