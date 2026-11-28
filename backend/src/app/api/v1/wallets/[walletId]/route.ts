import { route } from "@/shared/http/route";
import { unlinkWallet } from "@/modules/identity";

export const DELETE = route(
  { auth: "session", org: "none", idempotent: true, rateLimit: "write", templatePath: "/api/v1/wallets/[walletId]" },
  async ({ ctx, tx, params }) => unlinkWallet(ctx, tx, params.walletId)
);
