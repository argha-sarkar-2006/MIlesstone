import { z } from "zod";
import { route } from "@/shared/http/route";
import { zSig65 } from "@/shared/http/schemas";
import { singleLogin } from "@/modules/identity";

const Input = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("siwe"),
    message: z.string().min(10),
    signature: zSig65,
  }),
  z.object({
    provider: z.literal("token"),
    email: z.string().email(),
    token: z.string().min(6),
  }),
  z.object({
    provider: z.literal("demo"),
    email: z.string().email(),
    name: z.string().min(1).max(120).optional(),
  }),
]);

export const POST = route(
  { auth: "public", idempotent: false, rateLimit: "auth", input: Input },
  async ({ ctx, input, resCookies }) => {
    const result = await singleLogin(
      ctx,
      input.provider === "siwe"
        ? { provider: "siwe", message: input.message, signature: input.signature as `0x${string}` }
        : input
    );

    const isSecure = (process.env.APP_URL ?? "").startsWith("https://");
    const cookieName = isSecure ? "__Secure-authjs.session-token" : "authjs.session-token";
    resCookies.set(cookieName, result.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      path: "/",
      expires: new Date(result.expiresAt),
    });

    return {
      user: result.user,
      platformRoles: result.platformRoles,
      wallets: result.wallets,
      availableDashboards: result.availableDashboards,
      session: { expiresAt: result.expiresAt },
    };
  }
);
