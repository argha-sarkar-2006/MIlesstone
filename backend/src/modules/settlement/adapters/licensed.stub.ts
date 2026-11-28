import { ApiError } from "../../../shared/http/errors";
import type { SettlementAdapter } from "./index";

export class LicensedPaymentSettlementAdapter implements SettlementAdapter {
  readonly rail = "PROVIDER_INR" as const;
  readonly isRealMoney = true;

  async precheck(): Promise<never> {
    throw new ApiError("FEATURE_DISABLED", "No licensed provider configured");
  }
  async execute(): Promise<never> {
    throw new ApiError("FEATURE_DISABLED", "No licensed provider configured");
  }
  async reconcile(): Promise<never> {
    throw new ApiError("FEATURE_DISABLED", "No licensed provider configured");
  }
  async payoutStatus(): Promise<never> {
    throw new ApiError("FEATURE_DISABLED", "No licensed provider configured");
  }
}
