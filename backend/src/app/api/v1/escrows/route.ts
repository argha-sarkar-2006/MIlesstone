import { z } from "zod";
import { route } from "@/shared/http/route";
import { decodeCursor, parseLimit } from "@/shared/http/pagination";
import { AcceptanceCriterionSchema, zSeconds, zWeiPositive } from "@/shared/http/schemas";
import { createEscrowDraft, listEscrows } from "@/modules/escrow";

const CreateEscrowInput = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(4000).optional(),
  projectId: z.string().uuid().optional(),
  rail: z.enum(["TESTNET_SEPOLIA", "TESTNET_LOCAL", "PROVIDER_INR"]).optional(),
  client: z.union([
    z.object({ self: z.literal(true) }),
    z.object({ email: z.string().email().optional() }),
  ]),
  freelancerMode: z.enum(["NAMED", "OPEN_INVITE"]).default("NAMED"),
  autoResolveEnabled: z.boolean().optional(),
  workWindowSeconds: zSeconds,
  reviewWindowSeconds: zSeconds,
  milestones: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        description: z.string().max(2000).optional(),
        amountWei: zWeiPositive,
        acceptanceCriteria: z.array(AcceptanceCriterionSchema).min(1).max(20),
      })
    )
    .min(1)
    .max(20),
});

export const GET = route(
  { auth: "sessionOrApiKey", rateLimit: "read" },
  async ({ ctx, tx, req }) => {
    const url = req.nextUrl;
    return listEscrows(ctx, tx, {
      scope: url.searchParams.get("scope") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      limit: parseLimit(url.searchParams.get("limit")),
      cursor: decodeCursor(url.searchParams.get("cursor")),
    });
  }
);

export const POST = route(
  { auth: "sessionOrApiKey", idempotent: true, rateLimit: "write", input: CreateEscrowInput, status: 201 },
  async ({ ctx, tx, input }) => createEscrowDraft(ctx, tx, input)
);
