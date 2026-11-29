import { z } from "zod";
import { route } from "@/shared/http/route";
import { setSessionCookie } from "@/shared/http/cors";
import { registerUser } from "@/modules/identity";

const Input = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(["CLIENT", "FREELANCER"]).default("CLIENT"),
});

export const POST = route(
  { auth: "public", idempotent: false, noTx: true, rateLimit: "auth", input: Input, status: 201 },
  async ({ ctx, input, resCookies }) => {
    const result = await registerUser(ctx, input);
    setSessionCookie(resCookies, result.sessionToken, result.expiresAt);

    return {
      user: result.user,
      platformRoles: result.platformRoles,
      wallets: result.wallets,
      availableDashboards: result.availableDashboards,
      session: { expiresAt: result.expiresAt },
    };
  }
);
