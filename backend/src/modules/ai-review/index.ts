import { runClaudeReview, type ReviewInput, type ReviewResult } from "./adapter.claude";
import { runQwenReview } from "./adapter.qwen";

export { AIReviewOutputSchema, validateAIReviewSemantics } from "./schema";
export type { AIReviewOutput } from "./schema";
export { runClaudeReview } from "./adapter.claude";
export type { ReviewInput, ReviewResult } from "./adapter.claude";
export { runQwenReview, type FetchLike } from "./adapter.qwen";
export { buildCanonicalAIReport } from "./report";
export { processAIReviewJob } from "./service";

export function resolveAIProvider(): "qwen" | "anthropic" {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit === "anthropic") return "anthropic";
  if (explicit === "qwen") return "qwen";
  return process.env.QWEN_API_KEY?.trim() ? "qwen" : "anthropic";
}

export function defaultAIModel(): string {
  const provider = resolveAIProvider();
  const envModel = process.env.AI_MODEL?.trim();
  if (provider === "qwen") {
    const qwenModel = process.env.QWEN_MODEL?.trim();
    if (qwenModel) return qwenModel;
    if (envModel && !envModel.startsWith("claude-")) return envModel;
    return (process.env.QWEN_BASE_URL ?? "").includes("modelscope")
      ? "Qwen/Qwen2.5-72B-Instruct"
      : "qwen-plus";
  }
  return envModel || "claude-opus-4-5";
}

export async function runAIReview(input: ReviewInput): Promise<ReviewResult> {
  return resolveAIProvider() === "qwen" ? runQwenReview(input) : runClaudeReview(input);
}
