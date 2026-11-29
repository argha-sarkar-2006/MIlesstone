import { sha256Hex } from "../../shared/canonical";
import { validateRawReviewOutput, type ReviewInput, type ReviewResult } from "./adapter.claude";
import { buildReviewPromptContent, getSystemPrompt } from "./prompt.v1";

type QwenChatResponse = {
  model?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: { content?: string | null };
  }>;
  usage?: unknown;
  error?: { message?: string };
};

export type FetchLike = (url: string, init: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

/**
 * Qwen (Alibaba DashScope OpenAI-compatible) dispute & evidence review adapter.
 */
export async function runQwenReview(
  input: ReviewInput,
  opts?: { fetchOverride?: FetchLike; apiKey?: string; model?: string; promptVersion?: string }
): Promise<ReviewResult> {
  const apiKey = opts?.apiKey ?? process.env.QWEN_API_KEY?.trim() ?? "";
  const baseUrl = (
    process.env.QWEN_BASE_URL?.trim() || "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
  ).replace(/\/+$/, "");
  const requestedModel =
    opts?.model ??
    (process.env.QWEN_MODEL?.trim() ||
      (process.env.AI_MODEL && !process.env.AI_MODEL.startsWith("claude-")
        ? process.env.AI_MODEL
        : baseUrl.includes("modelscope")
        ? "Qwen/Qwen2.5-72B-Instruct"
        : "qwen-plus"));
  const promptVersion = opts?.promptVersion ?? process.env.AI_PROMPT_VERSION ?? "review-v2";
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 90_000);

  const { text: systemPrompt, hash: promptHash } = getSystemPrompt(promptVersion);
  const userContent = buildReviewPromptContent(input);
  const inputSha256 = sha256Hex(userContent);

  if (!apiKey) {
    return {
      status: "FAILED",
      reason: "QWEN_API_KEY is not configured",
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  const doFetch: FetchLike = opts?.fetchOverride ?? (fetch as unknown as FetchLike);
  const res = await doFetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: requestedModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    return {
      status: "FAILED",
      reason: `Qwen API HTTP ${res.status}: ${errBody.slice(0, 300)}`,
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  const data = (await res.json()) as QwenChatResponse;
  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length" || choice?.finish_reason === "content_filter") {
    return {
      status: "FAILED",
      reason: String(choice.finish_reason),
      requestedModel,
      promptVersion,
      promptHash,
      inputSha256,
    };
  }

  const text = choice?.message?.content ?? "";
  return validateRawReviewOutput({
    text,
    input,
    servedModel: data.model ?? requestedModel,
    requestedModel,
    promptVersion,
    promptHash,
    inputSha256,
    usage: data.usage ?? null,
  });
}
