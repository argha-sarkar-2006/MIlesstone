import React, { useEffect, useState } from "react";
import { WizardShell } from "../shared/WizardShell";
import { ClientBasicsStep } from "./steps/ClientBasicsStep";
import { ClientContactStep } from "./steps/ClientContactStep";
import { ClientPreferencesStep } from "./steps/ClientPreferencesStep";
import { ClientPaymentStep } from "./steps/ClientPaymentStep";
import { ClientVerificationStep } from "./steps/ClientVerificationStep";
import { AgreementsStep } from "../freelancer/steps/AgreementsStep";
import { CLIENT_STEPS } from "../../../schemas/clientSetup";
import type { ClientSetupData } from "../../../schemas/clientSetup";
import { useAutosaveDraft } from "../../../hooks/useAutosaveDraft";

const DRAFT_KEY = "client-setup";

function triggerStepSubmit() {
  const btn = document.getElementById("step-submit");
  if (btn) (btn as HTMLButtonElement).click();
}

function ReviewSummaryClient({
  data, onEdit, onSubmit, isSubmitting,
}: { data: Partial<ClientSetupData>; onEdit: (idx: number) => void; onSubmit: () => void; isSubmitting?: boolean }) {
  function Row({ label, value }: { label: string; value?: string | null }) {
    return (
      <div className="flex gap-2 text-sm">
        <span className="text-slate-400 w-40 shrink-0">{label}</span>
        <span className="text-slate-800 font-medium">{value ?? "—"}</span>
      </div>
    );
  }

  function Section({ title, idx, children }: { title: string; idx: number; children: React.ReactNode }) {
    return (
      <div className="border-b border-slate-100 pb-4 mb-4 last:border-0">
        <div className="flex justify-between mb-2">
          <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
          <button onClick={() => onEdit(idx)} type="button" className="text-xs text-blue-600 hover:underline">Edit</button>
        </div>
        <div className="space-y-1">{children}</div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-lg font-bold text-slate-800 mb-1">Review your client profile</h2>
      <p className="text-sm text-slate-500 mb-6">Check everything before submitting.</p>

      <Section title="Basics" idx={0}>
        {data.logoUrl && <img src={data.logoUrl} alt="Logo" className="h-12 w-12 rounded object-contain border border-slate-200 mb-2" />}
        <Row label="Name / Company" value={data.companyOrName} />
        <Row label="Industry" value={data.industry} />
        <Row label="Company size" value={data.companySize} />
        <Row label="Website" value={data.website} />
      </Section>

      <Section title="Contact" idx={1}>
        <Row label="Email" value={data.contactEmail} />
        <Row label="Phone" value={data.contactPhone} />
        <Row label="Location" value={data.location} />
        <Row label="Timezone" value={data.timezone} />
      </Section>

      <Section title="Preferences" idx={2}>
        <Row label="Budget range" value={data.typicalBudgetRange} />
        <Row label="Urgency" value={data.hiringUrgency} />
        <Row label="Preferred level" value={data.preferredFreelancerLevel} />
        <Row label="Communication" value={data.communicationStyle} />
      </Section>

      <Section title="Payment" idx={3}>
        <Row label="Method" value={data.paymentMethod} />
      </Section>

      <Section title="Agreements" idx={5}>
        <Row label="Terms" value={data.termsAccepted ? "Accepted" : "Not accepted"} />
        <Row label="Code of conduct" value={data.conductAccepted ? "Accepted" : "Not accepted"} />
        <Row label="Escrow policy" value={data.escrowAccepted ? "Accepted" : "Not accepted"} />
      </Section>

      <div className="mt-6 flex justify-end">
        <button onClick={onSubmit} disabled={isSubmitting} type="button"
          className="rounded-lg bg-green-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50 transition">
          {isSubmitting ? "Submitting…" : "Submit Profile →"}
        </button>
      </div>
    </div>
  );
}

export function ClientSetupWizard() {
  const [stepIdx, setStepIdx] = useState(0);
  const [formData, setFormData] = useState<Partial<ClientSetupData>>({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentStep = CLIENT_STEPS[stepIdx];
  const isReview = currentStep.key === "review";

  const { status: autosaveStatus, loadDraft, clearDraft } = useAutosaveDraft({ key: DRAFT_KEY, data: formData });

  useEffect(() => {
    const draft = loadDraft();
    if (draft && Object.keys(draft).length > 0) setFormData(draft);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function mergeAndAdvance(stepData: Partial<ClientSetupData>) {
    setFormData((prev) => ({ ...prev, ...stepData }));
    setStepIdx((i) => Math.min(i + 1, CLIENT_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleFinalSubmit() {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/v1/setup/client", {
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
      setSubmitError(e.message ?? "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="card p-10 max-w-md w-full text-center">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">Profile submitted!</h1>
          <p className="text-slate-500 mb-6">Your client profile is ready. Start posting projects.</p>
          <a href="/client/overview" className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition">
            Go to dashboard →
          </a>
        </div>
      </div>
    );
  }

  const stepProps = { onNext: mergeAndAdvance, defaultValues: formData };

  return (
    <WizardShell
      title="Client Setup"
      stepIndex={stepIdx}
      totalSteps={CLIENT_STEPS.length}
      stepLabel={currentStep.label}
      autosaveStatus={autosaveStatus}
      skippable={currentStep.skippable}
      onBack={stepIdx > 0 ? () => { setStepIdx((i) => i - 1); window.scrollTo({ top: 0 }); } : undefined}
      onNext={isReview ? handleFinalSubmit : triggerStepSubmit}
      onSkip={currentStep.skippable ? () => { setStepIdx((i) => i + 1); window.scrollTo({ top: 0 }); } : undefined}
      nextLabel={isReview ? "Submit Profile" : "Continue →"}
      isSubmitting={isSubmitting}
    >
      {submitError && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{submitError}</div>
      )}
      {currentStep.key === "basics" && <ClientBasicsStep {...stepProps} />}
      {currentStep.key === "contact" && <ClientContactStep {...stepProps} />}
      {currentStep.key === "preferences" && <ClientPreferencesStep {...stepProps} />}
      {currentStep.key === "payment" && <ClientPaymentStep {...stepProps} />}
      {currentStep.key === "verification" && <ClientVerificationStep {...stepProps} />}
      {currentStep.key === "agreements" && <AgreementsStep {...stepProps} />}
      {currentStep.key === "review" && (
        <ReviewSummaryClient data={formData} onEdit={setStepIdx} onSubmit={handleFinalSubmit} isSubmitting={isSubmitting} />
      )}
    </WizardShell>
  );
}
