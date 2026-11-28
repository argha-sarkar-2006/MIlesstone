import { z } from "zod";
import { route } from "@/shared/http/route";
import { createClientObjection } from "@/modules/escrow";

const Input = z.object({ reason: z.string().min(1).max(2000) });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "disputeGriefing", input: Input, status: 201, templatePath: "/api/v1/milestones/[id]/objection" },
  async ({ ctx, tx, params, input }) => createClientObjection(ctx, tx, params.id, input.reason)
);
