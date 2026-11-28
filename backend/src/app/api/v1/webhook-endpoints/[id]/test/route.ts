import { route } from "@/shared/http/route";
import { testWebhookEndpoint } from "@/modules/notification";

export const POST = route(
  { auth: "session", idempotent: true, rateLimit: "webhookOps", templatePath: "/api/v1/webhook-endpoints/[id]/test" },
  async ({ ctx, tx, params }) => testWebhookEndpoint(ctx, tx, params.id)
);
