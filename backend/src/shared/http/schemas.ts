import { getAddress } from "viem";
import { z } from "zod";

export const zWei = z.string().regex(/^(0|[1-9]\d{0,77})$/, "invalid wei integer string").transform(BigInt);

export const zWeiPositive = zWei.refine(
  (v) => v > 0n && v <= (1n << 128n) - 1n,
  "must fit uint128 and be > 0"
);

export const zAddress = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "invalid EVM address")
  .transform((a) => getAddress(a));

export const zTxHash = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "invalid tx hash");

export const zSig65 = z.string().regex(/^0x[0-9a-fA-F]{130}$/, "signature must be 65 bytes");

export const zSeconds = z.number().int().min(60).max(60 * 60 * 24 * 90);

export const AcceptanceCriterionSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().min(1).max(1000),
  kind: z.enum(["OBJECTIVE", "SUBJECTIVE"]),
  checkMethod: z
    .union([
      z.null(),
      z.object({ type: z.literal("FILE_PRESENT"), mime: z.string().min(1) }),
      z.object({ type: z.literal("FILE_COUNT_MIN"), n: z.number().int().min(1).max(20) }),
    ])
    .default(null),
});

export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterionSchema>;

export const OrgPolicySchema = z.object({
  minConfidence: z.string().default("0.95"),
  maxAutoReleasePaise: z.number().int().positive().default(500_000),
  inrPerEthRate: z.string().default("300000"),
  rateSource: z.string().default("FIXED_DEMO"),
  maxAutoReleaseWei: z.string().default("16666666666666666"),
  version: z.number().int().positive().default(1),
});

export type OrgPolicy = z.infer<typeof OrgPolicySchema>;
