import { z } from "zod";
import { route } from "@/shared/http/route";
import { requestFreelancerDispute } from "@/modules/dispute";

const Input = z.object({ reason: z.string().min(1).max(2000) });

export const POST = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "disputeGriefing", input: Input, status: 201, templatePath: "/api/v1/milestones/[id]/dispute-requests" },
  async ({ ctx, tx, params, input }) => requestFreelancerDispute(ctx, tx, params.id, input.reason)
);
