import { z } from "zod";

export const AIReviewOutputSchema = z
  .object({
    schema_version: z.literal("ai-review.v1"),
    verdict: z.enum(["PASS", "FAIL", "INSUFFICIENT_EVIDENCE"]),
    confidence: z.number().min(0).max(1),
    findings: z.array(
      z.object({
        criterion_id: z.string(),
        status: z.enum(["MET", "NOT_MET", "UNCLEAR"]),
        explanation: z.string().max(2000),
        evidence_refs: z.array(z.string()),
      })
    ),
    unmet_criteria: z.array(z.string()),
    missing_evidence: z.array(z.string()),
    contradictions: z.array(
      z.object({
        description: z.string().max(2000),
        evidence_refs: z.array(z.string()),
      })
    ),
    evidence_refs: z.array(z.string()),
    auto_resolution_eligible: z.boolean(),
    injection_suspected: z.boolean(),
    reasoning: z.string().max(8000),
  })
  .strict();

export type AIReviewOutput = z.infer<typeof AIReviewOutputSchema>;

export function validateAIReviewSemantics(
  output: AIReviewOutput,
  expectedCriterionIds: string[],
  validEvidenceIds: string[]
): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const expectedSet = new Set(expectedCriterionIds);
  const validEvSet = new Set(validEvidenceIds);

  if (output.findings.length !== expectedSet.size) {
    errors.push(
      `findings count ${output.findings.length} does not match criteria count ${expectedSet.size}`
    );
  }
  const seenCriteria = new Set<string>();
  const notMetIds = new Set<string>();
  for (const f of output.findings) {
    if (!expectedSet.has(f.criterion_id)) {
      errors.push(`unknown criterion_id in findings: ${f.criterion_id}`);
    }
    if (seenCriteria.has(f.criterion_id)) {
      errors.push(`duplicate criterion_id in findings: ${f.criterion_id}`);
    }
    seenCriteria.add(f.criterion_id);
    if (f.status === "NOT_MET") notMetIds.add(f.criterion_id);
    for (const ref of f.evidence_refs) {
      if (!validEvSet.has(ref)) {
        errors.push(`unknown evidence_ref in finding: ${ref}`);
      }
    }
  }
  for (const ref of output.evidence_refs) {
    if (!validEvSet.has(ref)) {
      errors.push(`unknown top-level evidence_ref: ${ref}`);
    }
  }
  for (const c of output.contradictions) {
    for (const ref of c.evidence_refs) {
      if (!validEvSet.has(ref)) {
        errors.push(`unknown evidence_ref in contradiction: ${ref}`);
      }
    }
  }

  const unmetSet = new Set(output.unmet_criteria);
  if (
    unmetSet.size !== notMetIds.size ||
    [...notMetIds].some((id) => !unmetSet.has(id))
  ) {
    errors.push("unmet_criteria must equal the exact set of NOT_MET findings");
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
