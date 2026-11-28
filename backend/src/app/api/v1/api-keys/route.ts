import { z } from "zod";
import { route } from "@/shared/http/route";
import { createApiKey, listApiKeys } from "@/modules/identity";

const Input = z.object({
  name: z.string().min(1).max(100),
  scopes: z.array(z.string()).min(1),
  expiresAt: z.string().datetime().optional(),
});

export const GET = route({ auth: "session", rateLimit: "read" }, async ({ ctx, tx }) =>
  listApiKeys(ctx, tx)
);

export const POST = route(
  { auth: "session", idempotent: true, rateLimit: "write", input: Input, status: 201 },
  async ({ ctx, tx, input }) => createApiKey(ctx, tx, input)
);
