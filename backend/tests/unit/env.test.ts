import { describe, expect, it } from "vitest";
import { parseEnvForRole } from "../../src/shared/config/env";

const baseWeb = {
  NODE_ENV: "test",
  APP_ENV: "local",
  DATABASE_URL: "postgresql://ml_app:pw@localhost:5432/milestonelock",
  REDIS_URL: "redis://localhost:6379",
  AUTH_SECRET: "0123456789abcdef0123456789abcdef",
  API_KEY_PEPPER: "0123456789abcdef0123456789abcdef",
  S3_ACCESS_KEY_ID: "minio",
  S3_SECRET_ACCESS_KEY: "minio12345",
  WEBHOOK_SECRET_ENC_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
};

const baseAi = {
  NODE_ENV: "test",
  APP_ENV: "local",
  DATABASE_URL: "postgresql://ml_ai:pw@localhost:5432/milestonelock",
  REDIS_URL: "redis://localhost:6379",
  S3_READONLY_ACCESS_KEY_ID: "minio-ro",
  S3_READONLY_SECRET_ACCESS_KEY: "minio-ro-secret",
  ANTHROPIC_API_KEY: "sk-ant-test",
};

const baseCore = {
  NODE_ENV: "test",
  APP_ENV: "local",
  DATABASE_URL: "postgresql://ml_app:pw@localhost:5432/milestonelock",
  REDIS_URL: "redis://localhost:6379",
  S3_ACCESS_KEY_ID: "minio",
  S3_SECRET_ACCESS_KEY: "minio12345",
  WEBHOOK_SECRET_ENC_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
  AUTOMATION_RELAYER_KEY: "0x" + "11".repeat(32),
  EVIDENCE_ANCHOR_RELAYER_KEY: "0x" + "22".repeat(32),
};

describe("Process role env isolation", () => {
  it("parses valid web, core, and ai environments", () => {
    expect(parseEnvForRole("web", baseWeb).CHAIN_ID).toBe(31337);
    expect(parseEnvForRole("core", baseCore).MALWARE_SCAN_MODE).toBe("stub");
    expect(parseEnvForRole("ai", baseAi).AI_MODEL).toBe("claude-opus-4-5");
  });

  it("rejects forbidden chain/webhook/relayer variables in ai role", () => {
    expect(() => parseEnvForRole("ai", { ...baseAi, RPC_URL: "http://127.0.0.1:8545" })).toThrow();
    expect(() =>
      parseEnvForRole("ai", { ...baseAi, AUTOMATION_RELAYER_KEY: "0x" + "11".repeat(32) })
    ).toThrow();
    expect(() =>
      parseEnvForRole("ai", { ...baseAi, WEBHOOK_SECRET_ENC_KEY: "abc" })
    ).toThrow();
  });

  it("rejects ANTHROPIC_API_KEY in web and core roles", () => {
    expect(() => parseEnvForRole("web", { ...baseWeb, ANTHROPIC_API_KEY: "sk-ant" })).toThrow();
    expect(() => parseEnvForRole("core", { ...baseCore, ANTHROPIC_API_KEY: "sk-ant" })).toThrow();
  });

  it("requires an explicit Redis URL", () => {
    expect(() => parseEnvForRole("web", { ...baseWeb, REDIS_URL: undefined })).toThrow();
  });

  it("rejects identical relayer keys and stub malware scan in production", () => {
    expect(() =>
      parseEnvForRole("core", {
        ...baseCore,
        EVIDENCE_ANCHOR_RELAYER_KEY: baseCore.AUTOMATION_RELAYER_KEY,
      })
    ).toThrow();
    expect(() =>
      parseEnvForRole("core", {
        ...baseCore,
        APP_ENV: "production",
        MALWARE_SCAN_MODE: "stub",
      })
    ).toThrow();
  });
});
