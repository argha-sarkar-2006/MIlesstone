import { z } from "zod";
import { route } from "@/shared/http/route";
import { zAddress } from "@/shared/http/schemas";
import { issueLoginChallenge } from "@/modules/identity";

const Input = z.object({
  provider: z.literal("siwe").default("siwe"),
  address: zAddress,
});

export const POST = route(
  { auth: "public", idempotent: false, rateLimit: "auth", input: Input },
  async ({ input }) => issueLoginChallenge(input.address)
);
