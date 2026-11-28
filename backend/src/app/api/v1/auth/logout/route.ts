import { route } from "@/shared/http/route";
import { logoutSession } from "@/modules/identity";

export const POST = route(
  { auth: "session", idempotent: false, noTx: true, rateLimit: "auth" },
  async ({ ctx, req, resCookies }) => {
    const token =
      req.cookies.get("__Secure-authjs.session-token")?.value ??
      req.cookies.get("authjs.session-token")?.value;

    const out = await logoutSession(ctx, token);
    resCookies.delete("__Secure-authjs.session-token", "/");
    resCookies.delete("authjs.session-token", "/");
    return out;
  }
);
