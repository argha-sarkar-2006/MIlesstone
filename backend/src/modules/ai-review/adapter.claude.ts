import Anthropic from "@anthropic-ai/sdk";
import { sha256Hex } from "../../shared/canonical";
import {
  buildReviewPromptContent,
  getSystemPrompt,
  type DisputePromptContext,
} from "./prompt.v1";
import { AIReviewOutputSchema, validateAIReviewSemantics, type AIReviewOutput } from "./schema";

export type ReviewInput = {
  criteria: { id: string; text: string; kind: string }[];
  evidenceItems: { id: string; sha256: string; mime: string; extractedText: string }[];
  submissionNotes?: string | null;
  disputeContext?: DisputePromptContext | null;
};

export type ReviewResult =
  | {
      status: "OK";
      output: AIReviewOutput;
      rawOutput: unknown;
      servedModel: string;
      requestedModel: string;
      promptVersion: string;
      promptHash: string;
      inputSha256: string;
      usage: unknown;
    }
  | {
      status: "FAILED" | "INVALID_OUTPUT";
      reason: string;
      rawOutput?: unknown;
      issues?: unknown;
      requestedModel: string;
      promptVersion: string;
      promptHash: string;
      inputSha256: string;
    };

function safeJsonParse(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

export function validateRawReviewOutput(params: {
  text: string;
  input: ReviewInput;
  servedModel: string;
  requestedModel: string;
  promptVersion: string;
  promptHash: string;
  inputSha256: string;
  usage: unknown;
}): ReviewResult {
  const { text, input, servedModel, requestedModel, promptVersion, promptHash, inputSha256, usage } =
    params;
  const rawParsed = safeJsonParse(text);
  const parsed = AIReviewOutputSchema.safeParse(rawParsed);

  if (!parsed.success) {
    return {
      status: "INVALID_OUTPUT",
      reason: "Schema validation failed",
      rawOutput: rawParsed,
      issues: parsed.error.issues,
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  const semantic = validateAIReviewSemantics(
    parsed.data,
    input.criteria.map((c) => c.id),
    input.evidenceItems.map((e) => e.id)
  );
  if (!semantic.ok) {
    return {
      status: "INVALID_OUTPUT",
      reason: "Semantic validation failed",
      rawOutput: rawParsed,
      issues: semantic.errors,
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  return {
    status: "OK",
    output: parsed.data,
    rawOutput: rawParsed,
    servedModel,
    requestedModel,
    promptVersion,
    promptHash,
    inputSha256,
    usage,
  };
}

export async function runClaudeReview(
  input: ReviewInput,
  clientOverride?: Anthropic
): Promise<ReviewResult> {
  const requestedModel = process.env.AI_MODEL ?? "claude-opus-4-5";
  const promptVersion = process.env.AI_PROMPT_VERSION ?? "review-v2";
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 90_000);
  const { text: systemPrompt, hash: promptHash } = getSystemPrompt(promptVersion);
  const userContent = buildReviewPromptContent(input);
  const inputSha256 = sha256Hex(userContent);

  const client =
    clientOverride ??
    new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      timeout: timeoutMs,
      maxRetries: 2,
    });

  const res = await client.messages.create({
    model: requestedModel,
    max_tokens: 16_000,
    system: systemPrompt,
    messages: [{ role: "user", content: userContent }],
  });

  if (res.stop_reason === "max_tokens" || (res.stop_reason as string) === "refusal") {
    return {
      status: "FAILED",
      reason: String(res.stop_reason),
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  const textBlock = [...res.content].reverse().find((b) => b.type === "text");
  const text = textBlock && "text" in textBlock ? textBlock.text : "";
  return validateRawReviewOutput({
    text,
    input,
    servedModel: res.model,
    requestedModel,
    promptVersion,
    promptHash,
    inputSha256,
    usage: res.usage,
  });
}
