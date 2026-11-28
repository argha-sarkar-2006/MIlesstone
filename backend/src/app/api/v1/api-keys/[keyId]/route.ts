import { route } from "@/shared/http/route";
import { revokeApiKey } from "@/modules/identity";

export const DELETE = route(
  { auth: "session", idempotent: true, rateLimit: "write", templatePath: "/api/v1/api-keys/[keyId]" },
  async ({ ctx, tx, params }) => revokeApiKey(ctx, tx, params.keyId)
);
