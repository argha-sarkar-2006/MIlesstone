import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "../../../shared/http/errors";

export type CashfreeEnvironment = "sandbox" | "production";

export type CashfreeOrderResponse = {
  cf_order_id: string;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: string;
  payment_session_id: string;
  created_at?: string;
};

export type CashfreeRefundResponse = {
  cf_refund_id: string;
  cf_payment_id?: string | number;
  order_id: string;
  refund_id: string;
  refund_amount: number;
  refund_currency?: string;
  refund_status: string;
};

export type CashfreeBeneficiaryResponse = {
  beneficiary_id: string;
  beneficiary_name: string;
  beneficiary_status?: string;
  beneficiary_instrument_details?: {
    bank_account_number?: string;
    bank_ifsc?: string;
    vpa?: string;
  };
};

export type CashfreeTransferResponse = {
  transfer_id: string;
  cf_transfer_id?: string;
  status: string;
  status_code?: string;
  status_description?: string;
  transfer_amount?: number;
  transfer_mode?: string;
  transfer_utr?: string | null;
};

type CashfreeCredentials = {
  env: CashfreeEnvironment;
  baseUrl: string;
  pgClientId: string;
  pgClientSecret: string;
  payoutClientId: string;
  payoutClientSecret: string;
  webhookSecrets: string[];
  pgApiVersion: string;
  payoutApiVersion: string;
};

/**
 * Converts integer paise (minor INR units) into a 2-decimal rupee number for Cashfree APIs.
 */
export function paiseToInrAmount(paise: bigint): number {
  if (paise <= 0n) throw new ApiError("VALIDATION_FAILED", "INR amount must be positive");
  const whole = paise / 100n;
  const frac = paise % 100n;
  const str = `${whole}.${frac.toString().padStart(2, "0")}`;
  const num = Number(str);
  if (!Number.isFinite(num)) {
    throw new ApiError("VALIDATION_FAILED", "INR amount exceeds numeric precision");
  }
  return num;
}

/**
 * Parses a decimal INR amount (e.g. 125.5 or "125.50") into integer paise without float drift.
 */
export function inrToPaise(amount: number | string): bigint {
  const raw = typeof amount === "number" ? amount.toFixed(2) : amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new ApiError("VALIDATION_FAILED", `Invalid INR amount '${raw}'`);
  }
  const [whole, frac = ""] = raw.split(".");
  return BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
}

function readCashfreeConfig(): CashfreeCredentials {
  const env: CashfreeEnvironment = process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
  const baseUrl = env === "production" ? "https://api.cashfree.com" : "https://sandbox.cashfree.com";
  const sharedId = process.env.CASHFREE_CLIENT_ID?.trim() ?? "";
  const sharedSecret = process.env.CASHFREE_CLIENT_SECRET?.trim() ?? "";
  const pgClientId = process.env.CASHFREE_PG_CLIENT_ID?.trim() || sharedId;
  const pgClientSecret = process.env.CASHFREE_PG_CLIENT_SECRET?.trim() || sharedSecret;
  const payoutClientId = process.env.CASHFREE_PAYOUT_CLIENT_ID?.trim() || sharedId;
  const payoutClientSecret = process.env.CASHFREE_PAYOUT_CLIENT_SECRET?.trim() || sharedSecret;
  const webhookSecrets = [
    process.env.CASHFREE_WEBHOOK_SECRET?.trim(),
    pgClientSecret,
    payoutClientSecret,
    sharedSecret,
  ].filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);

  return {
    env,
    baseUrl,
    pgClientId,
    pgClientSecret,
    payoutClientId,
    payoutClientSecret,
    webhookSecrets,
    pgApiVersion: process.env.CASHFREE_PG_API_VERSION?.trim() || "2025-01-01",
    payoutApiVersion: process.env.CASHFREE_PAYOUT_API_VERSION?.trim() || "2024-01-01",
  };
}

/**
 * Lightweight Cashfree Payment Gateway V3 + Payouts V2 REST client.
 */
const mimicOrders = new Map<string, number>();

export class CashfreeClient {
  private readonly cfg: CashfreeCredentials;

  constructor() {
    this.cfg = readCashfreeConfig();
  }

  get environment(): CashfreeEnvironment {
    return this.cfg.env;
  }

  private hasPgKeys(): boolean {
    return Boolean(this.cfg.pgClientId && this.cfg.pgClientSecret);
  }

  private hasPayoutKeys(): boolean {
    return Boolean(this.cfg.payoutClientId && this.cfg.payoutClientSecret);
  }

  isPgConfigured(): boolean {
    return this.hasPgKeys() || this.cfg.env === "sandbox";
  }

  isPayoutConfigured(): boolean {
    return this.hasPayoutKeys() || this.cfg.env === "sandbox";
  }

  private async request<T>(params: {
    suite: "pg" | "payout";
    method: "GET" | "POST";
    path: string;
    body?: unknown;
    idempotencyKey?: string;
  }): Promise<T> {
    const clientId = params.suite === "pg" ? this.cfg.pgClientId : this.cfg.payoutClientId;
    const clientSecret = params.suite === "pg" ? this.cfg.pgClientSecret : this.cfg.payoutClientSecret;
    const apiVersion = params.suite === "pg" ? this.cfg.pgApiVersion : this.cfg.payoutApiVersion;

    if (!clientId || !clientSecret) {
      throw new ApiError(
        "FEATURE_DISABLED",
        `Cashfree ${params.suite.toUpperCase()} sandbox credentials are not configured in backend .env`
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-client-id": clientId,
      "x-client-secret": clientSecret,
      "x-api-version": apiVersion,
    };
    if (params.idempotencyKey) {
      headers["x-idempotency-key"] = params.idempotencyKey;
    }

    const res = await fetch(`${this.cfg.baseUrl}${params.path}`, {
      method: params.method,
      headers,
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text };
      }
    }

    if (!res.ok) {
      const msg =
        typeof parsed.message === "string"
          ? parsed.message
          : `Cashfree ${params.suite.toUpperCase()} error (${res.status})`;
      throw new ApiError(res.status >= 500 ? "RPC_UNAVAILABLE" : "INVALID_STATE", msg, {
        status: res.status >= 500 ? 502 : 400,
        retryable: res.status >= 500 || res.status === 429,
        details: { provider: "cashfree", suite: params.suite, httpStatus: res.status, response: parsed },
      });
    }

    return parsed as T;
  }

  createOrder(input: {
    orderId: string;
    amountPaise: bigint;
    customerId: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone: string;
    returnUrl: string;
    notifyUrl?: string;
    orderNote?: string;
  }): Promise<CashfreeOrderResponse> {
    if (!this.hasPgKeys() && this.cfg.env === "sandbox") {
      const amount = paiseToInrAmount(input.amountPaise);
      mimicOrders.set(input.orderId, amount);
      return Promise.resolve({
        cf_order_id: `cf_mimic_${input.orderId}`,
        order_id: input.orderId,
        order_status: "ACTIVE",
        payment_session_id: `session_mimic_${input.orderId}`,
        order_amount: amount,
        order_currency: "INR",
      });
    }
    return this.request<CashfreeOrderResponse>({
      suite: "pg",
      method: "POST",
      path: "/pg/orders",
      idempotencyKey: input.orderId,
      body: {
        order_id: input.orderId,
        order_amount: paiseToInrAmount(input.amountPaise),
        order_currency: "INR",
        customer_details: {
          customer_id: input.customerId,
          customer_phone: input.customerPhone,
          ...(input.customerName ? { customer_name: input.customerName } : {}),
          ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
        },
        order_meta: {
          return_url: input.returnUrl,
          ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
        },
        ...(input.orderNote ? { order_note: input.orderNote } : {}),
      },
    });
  }

  getOrder(orderId: string): Promise<CashfreeOrderResponse> {
    if (!this.hasPgKeys() && this.cfg.env === "sandbox") {
      return Promise.resolve({
        cf_order_id: `cf_mimic_${orderId}`,
        order_id: orderId,
        order_status: "PAID",
        payment_session_id: `session_mimic_${orderId}`,
        order_amount: mimicOrders.get(orderId) ?? 0,
        order_currency: "INR",
      });
    }
    return this.request<CashfreeOrderResponse>({
      suite: "pg",
      method: "GET",
      path: `/pg/orders/${encodeURIComponent(orderId)}`,
    });
  }

  createRefund(
    orderId: string,
    input: { refundId: string; amountPaise: bigint; note?: string; speed?: "STANDARD" | "INSTANT" }
  ): Promise<CashfreeRefundResponse> {
    if (!this.hasPgKeys() && this.cfg.env === "sandbox") {
      return Promise.resolve({
        cf_refund_id: `cf_ref_mimic_${input.refundId}`,
        refund_id: input.refundId,
        order_id: orderId,
        refund_amount: paiseToInrAmount(input.amountPaise),
        refund_status: "SUCCESS",
        status_description: "Simulated Cashfree Sandbox refund",
      });
    }
    return this.request<CashfreeRefundResponse>({
      suite: "pg",
      method: "POST",
      path: `/pg/orders/${encodeURIComponent(orderId)}/refunds`,
      idempotencyKey: input.refundId,
      body: {
        refund_id: input.refundId,
        refund_amount: paiseToInrAmount(input.amountPaise),
        refund_speed: input.speed ?? "STANDARD",
        ...(input.note ? { refund_note: input.note } : {}),
      },
    });
  }

  getRefund(orderId: string, refundId: string): Promise<CashfreeRefundResponse> {
    if (!this.hasPgKeys() && this.cfg.env === "sandbox") {
      return Promise.resolve({
        cf_refund_id: `cf_ref_mimic_${refundId}`,
        refund_id: refundId,
        order_id: orderId,
        refund_amount: 0,
        refund_status: "SUCCESS",
        status_description: "Simulated Cashfree Sandbox refund",
      });
    }
    return this.request<CashfreeRefundResponse>({
      suite: "pg",
      method: "GET",
      path: `/pg/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}`,
    });
  }

  async upsertBeneficiary(input: {
    beneficiaryId: string;
    name: string;
    email: string;
    phone: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    vpa?: string;
  }): Promise<CashfreeBeneficiaryResponse> {
    if (!this.hasPayoutKeys() && this.cfg.env === "sandbox") {
      return {
        beneficiary_id: input.beneficiaryId,
        beneficiary_name: input.name,
        beneficiary_status: "VERIFIED",
      };
    }
    try {
      return await this.request<CashfreeBeneficiaryResponse>({
        suite: "payout",
        method: "POST",
        path: "/payout/beneficiary",
        idempotencyKey: `ben_${input.beneficiaryId}`,
        body: {
          beneficiary_id: input.beneficiaryId,
          beneficiary_name: input.name,
          beneficiary_instrument_details: {
            ...(input.bankAccountNumber ? { bank_account_number: input.bankAccountNumber } : {}),
            ...(input.bankIfsc ? { bank_ifsc: input.bankIfsc.toUpperCase() } : {}),
            ...(input.vpa ? { vpa: input.vpa } : {}),
          },
          beneficiary_contact_details: {
            beneficiary_email: input.email,
            beneficiary_phone: input.phone,
            beneficiary_country_code: "+91",
          },
        },
      });
    } catch (err) {
      // Idempotently return an existing Cashfree beneficiary when retrying onboarding.
      if (err instanceof ApiError && err.details?.httpStatus === 409) {
        return this.getBeneficiary(input.beneficiaryId);
      }
      throw err;
    }
  }

  getBeneficiary(beneficiaryId: string): Promise<CashfreeBeneficiaryResponse> {
    if (!this.hasPayoutKeys() && this.cfg.env === "sandbox") {
      return Promise.resolve({
        beneficiary_id: beneficiaryId,
        beneficiary_name: "Sandbox Beneficiary",
        beneficiary_status: "VERIFIED",
      });
    }
    return this.request<CashfreeBeneficiaryResponse>({
      suite: "payout",
      method: "GET",
      path: `/payout/beneficiary?beneficiary_id=${encodeURIComponent(beneficiaryId)}`,
    });
  }

  async createTransfer(input: {
    transferId: string;
    beneficiaryId: string;
    amountPaise: bigint;
    transferMode?: "imps" | "neft" | "rtgs" | "upi";
    remarks?: string;
  }): Promise<CashfreeTransferResponse> {
    if (!this.hasPayoutKeys() && this.cfg.env === "sandbox") {
      return {
        transfer_id: input.transferId,
        cf_transfer_id: `cf_tx_mimic_${input.transferId}`,
        status: "SUCCESS",
        transfer_amount: paiseToInrAmount(input.amountPaise),
      };
    }
    try {
      return await this.request<CashfreeTransferResponse>({
        suite: "payout",
        method: "POST",
        path: "/payout/transfers",
        idempotencyKey: input.transferId,
        body: {
          transfer_id: input.transferId,
          transfer_amount: paiseToInrAmount(input.amountPaise),
          ...(input.transferMode ? { transfer_mode: input.transferMode } : {}),
          beneficiary_details: {
            beneficiary_id: input.beneficiaryId,
          },
          ...(input.remarks ? { transfer_remarks: input.remarks } : {}),
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.details?.httpStatus === 409) {
        return this.getTransfer(input.transferId);
      }
      throw err;
    }
  }

  getTransfer(transferId: string): Promise<CashfreeTransferResponse> {
    if (!this.hasPayoutKeys() && this.cfg.env === "sandbox") {
      return Promise.resolve({
        transfer_id: transferId,
        cf_transfer_id: `cf_tx_mimic_${transferId}`,
        status: "SUCCESS",
      });
    }
    return this.request<CashfreeTransferResponse>({
      suite: "payout",
      method: "GET",
      path: `/payout/transfers?transfer_id=${encodeURIComponent(transferId)}`,
    });
  }

  /**
   * Verifies Cashfree webhook HMAC-SHA256 signature (`timestamp + rawBody` base64 digest).
   */
  verifyWebhookSignature(rawBody: string, signature: string | null, timestamp: string | null): boolean {
    if (!signature || !timestamp || this.cfg.webhookSecrets.length === 0) {
      return false;
    }
    const payload = `${timestamp}${rawBody}`;
    const sigBuf = Buffer.from(signature, "utf8");

    for (const secret of this.cfg.webhookSecrets) {
      const digest = createHmac("sha256", secret).update(payload).digest("base64");
      const digestBuf = Buffer.from(digest, "utf8");
      if (sigBuf.length === digestBuf.length && timingSafeEqual(sigBuf, digestBuf)) {
        return true;
      }
    }
    return false;
  }
}
