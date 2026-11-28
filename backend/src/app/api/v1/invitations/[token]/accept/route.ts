import { z } from "zod";
import { route } from "@/shared/http/route";
import { acceptInvitation } from "@/modules/invitations";

const Input = z.object({ walletId: z.string().uuid().optional() }).optional();

export const POST = route(
  { auth: "session", idempotent: true, rateLimit: "write", input: Input, templatePath: "/api/v1/invitations/[token]/accept" },
  async ({ ctx, tx, params, input }) => acceptInvitation(ctx, tx, params.token, input?.walletId)
);
