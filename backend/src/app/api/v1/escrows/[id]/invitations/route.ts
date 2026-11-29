import { z } from "zod";
import { route } from "@/shared/http/route";
import { inviteEscrowParticipant } from "@/modules/escrow";

const Input = z
  .object({
    role: z.enum(["CLIENT", "FREELANCER"]),
    email: z.string().email().optional(),
    name: z.string().min(1).max(120).optional(),
  })
  .refine((v) => v.role !== "CLIENT" || Boolean(v.email), {
    message: "Client email is required when inviting a CLIENT",
    path: ["email"],
  });

export const POST = route(
  {
    auth: "session",
    org: "fromResource",
    idempotent: true,
    rateLimit: "write",
    input: Input,
    status: 201,
    templatePath: "/api/v1/escrows/[id]/invitations",
  },
  async ({ ctx, tx, params, input }) => inviteEscrowParticipant(ctx, tx, params.id, input)
);
