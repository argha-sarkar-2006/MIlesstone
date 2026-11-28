import { route } from "@/shared/http/route";
import { markNotificationRead } from "@/modules/notification";

export const POST = route(
  { auth: "session", org: "none", idempotent: true, rateLimit: "write", templatePath: "/api/v1/notifications/[id]/read" },
  async ({ ctx, tx, params }) => markNotificationRead(ctx, tx, params.id)
);
