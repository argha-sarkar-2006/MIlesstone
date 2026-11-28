import { z } from "zod";
import { route } from "@/shared/http/route";
import { zAddress } from "@/shared/http/schemas";
import { issueSiweNonce } from "@/modules/identity";

const Input = z.object({ address: zAddress });

export const POST = route(
  { auth: "session", org: "none", idempotent: false, rateLimit: "auth", input: Input },
  async ({ ctx, tx, input }) => issueSiweNonce(ctx, tx, input.address)
);
