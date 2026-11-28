import { NextRequest } from "next/server";
import { withSystem } from "@/shared/db/context";
import { errorResponse, okResponse } from "@/shared/http/envelope";
import { ApiError } from "@/shared/http/errors";
import { resolveRequestId } from "@/shared/ids";
import { CashfreeClient, applyCashfreeWebhookEvent } from "@/modules/settlement";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const requestId = resolveRequestId(req.headers.get("x-request-id"));
  const { provider } = await context.params;

  if (provider.toLowerCase() !== "cashfree") {
    return errorResponse(new ApiError("NOT_FOUND", `Unsupported provider '${provider}'`), requestId);
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-webhook-signature");
    const timestamp = req.headers.get("x-webhook-timestamp");
    const client = new CashfreeClient();
    const signatureValid = client.verifyWebhookSignature(rawBody, signature, timestamp);

    if (!signatureValid) {
      return errorResponse(
        new ApiError("SIGNATURE_INVALID", "Invalid Cashfree webhook signature"),
        requestId
      );
    }

    const payload = JSON.parse(rawBody || "{}") as Record<string, unknown>;
    const result = await withSystem("webhook.cashfree", (tx) =>
      applyCashfreeWebhookEvent(tx, {
        provider: "cashfree",
        signatureValid,
        payload,
        requestId,
      })
    );

    return okResponse(result, { requestId });
  } catch (err) {
    const apiErr =
      err instanceof ApiError
        ? err
        : new ApiError("INTERNAL", err instanceof Error ? err.message : "Webhook failed");
    return errorResponse(apiErr, requestId);
  }
}
