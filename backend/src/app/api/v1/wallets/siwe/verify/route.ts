import { z } from "zod";
import { route } from "@/shared/http/route";
import { zSig65 } from "@/shared/http/schemas";
import { verifyAndLinkWallet } from "@/modules/identity";

const Input = z.object({ message: z.string().min(10), signature: zSig65 });

export const POST = route(
  { auth: "session", org: "none", idempotent: false, rateLimit: "auth", input: Input },
  async ({ ctx, tx, input }) =>
    verifyAndLinkWallet(ctx, tx, {
      message: input.message,
      signature: input.signature as `0x${string}`,
    })
);
