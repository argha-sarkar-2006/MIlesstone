import { z } from "zod";
import { route } from "@/shared/http/route";
import { ApiError } from "@/shared/http/errors";
import { getEscrowDetail } from "@/modules/escrow";

const PatchInput = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().max(4000).optional(),
  version: z.number().int().nonnegative(),
});

export const GET = route(
  { auth: "sessionOrApiKey", org: "fromResource", rateLimit: "read" },
  async ({ ctx, tx, params }) => getEscrowDetail(ctx, tx, params.id)
);

export const PATCH = route(
  { auth: "session", org: "fromResource", idempotent: true, rateLimit: "write", input: PatchInput, templatePath: "/api/v1/escrows/[id]" },
  async ({ ctx, tx, params, input }) => {
    const escrow = await tx.escrow.findUnique({ where: { id: params.id } });
    if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
    if (escrow.status !== "DRAFT") throw new ApiError("INVALID_STATE", "Only DRAFT escrows can be edited");
    if (escrow.version !== input.version) throw new ApiError("INVALID_STATE", "Stale version");
    void ctx;
    return tx.escrow.update({
      where: { id: escrow.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        version: { increment: 1 },
      },
    });
  }
);
