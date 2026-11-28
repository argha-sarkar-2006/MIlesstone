import { z } from "zod";
import { route } from "@/shared/http/route";
import { createWebhookEndpoint, listWebhookEndpoints } from "@/modules/notification";

const Input = z.object({
  url: z.string().url(),
  events: z.array(z.string()).default([]),
  description: z.string().max(255).optional(),
});

export const GET = route({ auth: "session", rateLimit: "read" }, async ({ ctx, tx }) =>
  listWebhookEndpoints(ctx, tx)
);

export const POST = route(
  { auth: "session", idempotent: true, rateLimit: "webhookOps", input: Input, status: 201 },
  async ({ ctx, tx, input }) => createWebhookEndpoint(ctx, tx, input)
);
