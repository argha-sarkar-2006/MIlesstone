import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { parseEnvForRole } from "../../src/shared/config/env";
import { CashfreeClient, inrToPaise, paiseToInrAmount } from "../../src/modules/settlement";
import {
  mapCashfreeRefundStatus,
  mapCashfreeTransferStatus,
} from "../../src/modules/settlement/adapters/cashfree";

const ORIG_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("Cashfree Sandbox INR adapter helpers", () => {
  it("converts integer paise <-> INR amounts cleanly without float drift", () => {
    expect(paiseToInrAmount(100n)).toBe(1);
    expect(paiseToInrAmount(12550n)).toBe(125.5);
    expect(paiseToInrAmount(500099n)).toBe(5000.99);
    expect(inrToPaise("125.50")).toBe(12550n);
    expect(inrToPaise(5000)).toBe(500000n);
    expect(() => paiseToInrAmount(0n)).toThrow();
    expect(() => inrToPaise("-10")).toThrow();
  });

  it("verifies Cashfree HMAC-SHA256 webhook signatures over timestamp + rawBody", () => {
    const secret = "cf_sandbox_test_secret_123456";
    process.env.CASHFREE_WEBHOOK_SECRET = secret;
    const client = new CashfreeClient();
    const ts = "1735689600000";
    const rawBody = JSON.stringify({
      type: "PAYMENT_SUCCESS_WEBHOOK",
      data: { order: { order_id: "ml_ord_123", order_status: "PAID" } },
    });
    const sig = createHmac("sha256", secret).update(`${ts}${rawBody}`).digest("base64");

    expect(client.verifyWebhookSignature(rawBody, sig, ts)).toBe(true);
    expect(client.verifyWebhookSignature(`${rawBody} `, sig, ts)).toBe(false);
    expect(client.verifyWebhookSignature(rawBody, "invalid", ts)).toBe(false);
    expect(client.verifyWebhookSignature(rawBody, sig, null)).toBe(false);
  });

  it("maps Cashfree Payouts V2 transfer and PG refund statuses accurately", () => {
    expect(mapCashfreeTransferStatus("SUCCESS")).toBe("SETTLED");
    expect(mapCashfreeTransferStatus("FAILED")).toBe("FAILED");
    expect(mapCashfreeTransferStatus("RECEIVED")).toBe("CREDITED");
    expect(mapCashfreeRefundStatus("SUCCESS")).toBe("REFUNDED");
    expect(mapCashfreeRefundStatus("PENDING")).toBe("REFUND_PENDING");
    expect(mapCashfreeRefundStatus("CANCELLED")).toBe("FAILED");
  });

  it("enforces Cashfree secret isolation in AI worker env schema", () => {
    const baseAi = {
      NODE_ENV: "test",
      APP_ENV: "local",
      DATABASE_URL: "postgresql://ml_ai:pw@localhost:5432/milestonelock",
      REDIS_URL: "redis://localhost:6379",
      S3_READONLY_ACCESS_KEY_ID: "minio-ro",
      S3_READONLY_SECRET_ACCESS_KEY: "minio-ro-secret",
      ANTHROPIC_API_KEY: "sk-ant-test",
    };
    expect(() =>
      parseEnvForRole("ai", { ...baseAi, CASHFREE_CLIENT_SECRET: "cf_secret" })
    ).toThrow();
    expect(() =>
      parseEnvForRole("ai", { ...baseAi, CASHFREE_PG_CLIENT_SECRET: "cf_pg_secret" })
    ).toThrow();
  });
});
