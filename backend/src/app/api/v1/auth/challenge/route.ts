import { z } from "zod";
import { route } from "@/shared/http/route";
import { zAddress } from "@/shared/http/schemas";
import { issueLoginChallenge } from "@/modules/identity";

const Input = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("siwe"),
    address: zAddress,
  }),
  z.object({
    provider: z.literal("email"),
    email: z.string().email(),
  }),
]);

export const POST = route(
  { auth: "public", idempotent: false, noTx: true, rateLimit: "auth", input: Input },
  async ({ input }) => issueLoginChallenge(input)
);
