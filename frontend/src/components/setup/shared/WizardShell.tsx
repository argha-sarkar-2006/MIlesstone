import React from "react";

interface AutosaveBadgeProps {
  status: "idle" | "saving" | "saved" | "error";
}

export function AutosaveBadge({ status }: AutosaveBadgeProps) {
  if (status === "idle") return null;

  const configs = {
    saving: { color: "text-slate-400", icon: "⏳", label: "Saving…" },
    saved: { color: "text-green-600", icon: "✓", label: "Draft saved" },
    error: { color: "text-amber-600", icon: "⚠", label: "Save failed" },
  } as const;

  const c = configs[status];
  return (
    <span className={`flex items-center gap-1 text-xs font-medium ${c.color}`}>
      <span aria-hidden="true">{c.icon}</span>
      {c.label}
    </span>
  );
}

interface WizardShellProps {
  title: string;
  stepIndex: number;
  totalSteps: number;
  stepLabel: string;
  autosaveStatus?: "idle" | "saving" | "saved" | "error";
  skippable?: boolean;
  onBack?: () => void;
  onNext: () => void;
  onSkip?: () => void;
  nextLabel?: string;
  isSubmitting?: boolean;
  children: React.ReactNode;
}

export function WizardShell({
  title,
  stepIndex,
  totalSteps,
  stepLabel,
  autosaveStatus = "idle",
  skippable,
  onBack,
  onNext,
  onSkip,
  nextLabel = "Continue",
  isSubmitting,
  children,
}: WizardShellProps) {
  // Don't count the final "review" step in the percentage
  const pct = Math.round(((stepIndex) / (totalSteps - 1)) * 100);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center px-4 py-10">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-xl font-bold text-slate-800">{title}</h1>
            <AutosaveBadge status={autosaveStatus} />
          </div>
          <p className="text-sm text-slate-500 mb-3">
            Step {stepIndex + 1} of {totalSteps} · {stepLabel}
          </p>
          {/* Progress bar */}
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${pct}% complete`}
            className="h-2 w-full rounded-full bg-slate-200 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-right text-xs text-slate-400 mt-1">{pct}% complete</p>
        </div>

        {/* Step dots */}
        <div className="flex gap-1.5 mb-6 flex-wrap">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 min-w-[8px] rounded-full transition-colors ${
                i < stepIndex
                  ? "bg-blue-600"
                  : i === stepIndex
                  ? "bg-blue-400"
                  : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Card */}
        <div className="card p-6 md:p-8">
          {children}
        </div>

        {/* Navigation */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <div>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                ← Back
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {skippable && onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className="text-sm text-slate-500 hover:text-slate-700 underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
              >
                Skip for now
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              {isSubmitting ? "Saving…" : nextLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
