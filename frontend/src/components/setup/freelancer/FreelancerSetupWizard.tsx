import React, { useCallback, useEffect, useState } from "react";
import { WizardShell } from "../shared/WizardShell";
import { ReviewSummaryFreelancer } from "../shared/ReviewSummaryFreelancer";
import { BasicsStep } from "./steps/BasicsStep";
import { SkillsStep } from "./steps/SkillsStep";
import { PortfolioStep } from "./steps/PortfolioStep";
import { PricingStep } from "./steps/PricingStep";
import { VerificationStep } from "./steps/VerificationStep";
import { PayoutStep } from "./steps/PayoutStep";
import { AgreementsStep } from "./steps/AgreementsStep";
import { FREELANCER_STEPS } from "../../../schemas/freelancerSetup";
import type { FreelancerSetupData, FreelancerSetupStep } from "../../../schemas/freelancerSetup";
import { useAutosaveDraft } from "../../../hooks/useAutosaveDraft";

const DRAFT_KEY = "freelancer-setup";

function triggerStepSubmit() {
  const btn = document.getElementById("step-submit");
  if (btn) (btn as HTMLButtonElement).click();
}

export function FreelancerSetupWizard() {
  const [stepIdx, setStepIdx] = useState(0);
  const [formData, setFormData] = useState<Partial<FreelancerSetupData>>({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentStep = FREELANCER_STEPS[stepIdx];
  const isReview = currentStep.key === "review";

  // Autosave
  const { status: autosaveStatus, loadDraft, clearDraft } = useAutosaveDraft({
    key: DRAFT_KEY,
    data: formData,
  });

  // Resume draft on mount
  useEffect(() => {
    const draft = loadDraft();
    if (draft && Object.keys(draft).length > 0) {
      setFormData(draft);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function mergeAndAdvance(stepData: Partial<FreelancerSetupData>) {
    setFormData((prev) => ({ ...prev, ...stepData }));
    setStepIdx((i) => Math.min(i + 1, FREELANCER_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setStepIdx((i) => Math.max(i - 1, 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function skipStep() {
    setStepIdx((i) => Math.min(i + 1, FREELANCER_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToStep(idx: number) {
    setStepIdx(idx);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleFinalSubmit() {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/v1/setup/freelancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message ?? "Submission failed");
      }
      clearDraft();
      setSubmitted(true);
    } catch (e: any) {
      setSubmitError(e.message ?? "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="card p-10 max-w-md w-full text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">Profile submitted!</h1>
          <p className="text-slate-500 mb-6">
            Your freelancer profile is under review. You'll be notified once it's approved.
          </p>
          <a
            href="/freelancer/overview"
            className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
          >
            Go to dashboard →
          </a>
        </div>
      </div>
    );
  }

  const stepProps = {
    onNext: mergeAndAdvance,
    defaultValues: formData,
  };

  return (
    <WizardShell
      title="Freelancer Setup"
      stepIndex={stepIdx}
      totalSteps={FREELANCER_STEPS.length}
      stepLabel={currentStep.label}
      autosaveStatus={autosaveStatus}
      skippable={currentStep.skippable}
      onBack={stepIdx > 0 ? goBack : undefined}
      onNext={isReview ? handleFinalSubmit : triggerStepSubmit}
      onSkip={currentStep.skippable ? skipStep : undefined}
      nextLabel={isReview ? "Submit Profile" : "Continue →"}
      isSubmitting={isSubmitting}
    >
      {submitError && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {submitError}
        </div>
      )}

      {currentStep.key === "basics" && <BasicsStep {...stepProps} />}
      {currentStep.key === "skills" && <SkillsStep {...stepProps} />}
      {currentStep.key === "portfolio" && <PortfolioStep {...stepProps} />}
      {currentStep.key === "pricing" && <PricingStep {...stepProps} />}
      {currentStep.key === "verification" && (
        <VerificationStep
          defaultValues={formData}
          onNext={mergeAndAdvance}
        />
      )}
      {currentStep.key === "payout" && <PayoutStep {...stepProps} />}
      {currentStep.key === "agreements" && <AgreementsStep {...stepProps} />}
      {currentStep.key === "review" && (
        <ReviewSummaryFreelancer
          data={formData}
          onEdit={goToStep}
          onSubmit={handleFinalSubmit}
          isSubmitting={isSubmitting}
        />
      )}
    </WizardShell>
  );
}
