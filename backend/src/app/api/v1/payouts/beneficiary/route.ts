import { z } from "zod";
import { route } from "@/shared/http/route";
import { getMyBeneficiary, registerMyBeneficiary } from "@/modules/settlement";

const RegisterBeneficiaryInput = z.object({
  beneficiaryName: z.string().min(2).max(100),
  email: z.string().email().optional(),
  phone: z.string().min(10).max(15),
  bankAccountNumber: z.string().min(6).max(24).optional(),
  bankIfsc: z.string().regex(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, "Invalid IFSC code").optional(),
  vpa: z.string().min(3).max(100).optional(),
});

export const GET = route(
  { auth: "session", org: "none", rateLimit: "read" },
  async ({ ctx, tx }) => getMyBeneficiary(ctx, tx)
);

export const POST = route(
  { auth: "session", org: "none", noTx: true, rateLimit: "write", input: RegisterBeneficiaryInput },
  async ({ ctx, input }) => registerMyBeneficiary(ctx, input)
);
