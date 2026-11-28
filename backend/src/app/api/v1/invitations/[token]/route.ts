import { route } from "@/shared/http/route";
import { previewInvitation } from "@/modules/invitations";

export const GET = route(
  { auth: "public", rateLimit: "public" },
  async ({ tx, params }) => previewInvitation(tx, params.token)
);
