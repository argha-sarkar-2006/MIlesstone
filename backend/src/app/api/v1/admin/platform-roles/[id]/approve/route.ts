import { route } from "@/shared/http/route";
import { approvePlatformRole } from "@/modules/identity";

export const POST = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", requireStepUp: true, idempotent: true, rateLimit: "write", templatePath: "/api/v1/admin/platform-roles/[id]/approve" },
  async ({ ctx, tx, params }) => approvePlatformRole(ctx, tx, params.id)
);
