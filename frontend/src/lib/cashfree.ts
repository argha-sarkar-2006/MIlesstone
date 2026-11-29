declare global {
  interface Window {
    Cashfree?: (opts: { mode: "sandbox" | "production" }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: "_modal" | "_self" | "_blank";
      }) => Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown }>;
    };
  }
}

let sdkLoadPromise: Promise<void> | null = null;

/**
 * Dynamically loads Cashfree's official browser v3 JS SDK (no npm bundle bloat or offline failures).
 */
export function loadCashfreeSdk(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser required"));
  if (window.Cashfree) return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error("Unable to load Cashfree Checkout SDK (https://sdk.cashfree.com/js/v3/cashfree.js)"));
    };
    document.head.appendChild(script);
  });
  return sdkLoadPromise;
}

export async function openCashfreeSandboxCheckout(params: {
  paymentSessionId: string;
  environment?: "sandbox" | "production";
}): Promise<{ error?: string; completed: boolean }> {
  if (params.paymentSessionId.startsWith("session_mimic_")) {
    const ok = window.confirm(
      "Cashfree Sandbox (Simulated): Confirm INR escrow payment now?"
    );
    return ok
      ? { completed: true }
      : { error: "Simulated Cashfree payment cancelled", completed: false };
  }

  await loadCashfreeSdk();
  if (!window.Cashfree) {
    throw new Error("Cashfree SDK did not initialize");
  }
  const cashfree = window.Cashfree({ mode: params.environment ?? "sandbox" });
  const result = await cashfree.checkout({
    paymentSessionId: params.paymentSessionId,
    redirectTarget: "_modal",
  });
  if (result.error) {
    return { error: result.error.message || "Cashfree payment cancelled or failed", completed: false };
  }
  return { completed: true };
}
