import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { projectSetupSchema } from "../../../schemas/projectSetup";
import type { ProjectSetupData, ProjectSetupStatus } from "../../../schemas/projectSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../shared/FormField";
import { MilestoneTable } from "../shared/MilestoneTable";
import { useAutosaveDraft } from "../../../hooks/useAutosaveDraft";

interface Props {
  projectId?: string;
  viewerRole: "client" | "freelancer";
  viewerId: string;
  initialData?: Partial<ProjectSetupData>;
  status?: ProjectSetupStatus;
  onStatusChange?: (newStatus: ProjectSetupStatus) => void;
}

type ProjectSetupFormInput = z.input<typeof projectSetupSchema>;

function StatusBanner({ status }: { status: ProjectSetupStatus }) {
  const configs: Record<ProjectSetupStatus, { label: string; color: string; icon: string }> = {
    DRAFT: { label: "Draft — client filling details", color: "bg-slate-100 text-slate-600", icon: "📝" },
    PENDING_FREELANCER: { label: "Pending freelancer review & confirmation", color: "bg-amber-50 text-amber-700", icon: "⏳" },
    PENDING_CLIENT: { label: "Pending client final sign-off", color: "bg-blue-50 text-blue-700", icon: "🔏" },
    SIGNED: { label: "Both parties have signed — ready to activate", color: "bg-green-50 text-green-700", icon: "✅" },
    ACTIVE: { label: "Project is active", color: "bg-teal-50 text-teal-700", icon: "🚀" },
  };
  const c = configs[status];
  return (
    <div className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium ${c.color}`}>
      <span>{c.icon}</span>
      <span>{c.label}</span>
    </div>
  );
}

function SectionHeading({ title, subtitle, roleTag }: { title: string; subtitle?: string; roleTag?: string }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-bold text-slate-800">{title}</h2>
        {roleTag && (
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
            {roleTag}
          </span>
        )}
      </div>
      {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
  );
}

function uid() { return Math.random().toString(36).slice(2, 10); }

export function ProjectSetupForm({
  projectId,
  viewerRole,
  viewerId,
  initialData,
  status = "DRAFT",
  onStatusChange,
}: Props) {
  const isClient = viewerRole === "client";
  const isFreelancer = viewerRole === "freelancer";
  const canEdit = status === "DRAFT" || (status === "PENDING_FREELANCER" && isFreelancer) || (status === "PENDING_CLIENT" && isClient);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProjectSetupFormInput, unknown, ProjectSetupData>({
    resolver: zodResolver(projectSetupSchema),
    defaultValues: {
      paymentType: "FIXED",
      milestones: [],
      deliverables: [],
      accessResources: [],
      revisionsAllowed: 2,
      ipOwnership: "CLIENT",
      escrowEnabled: true,
      freelancerConfirmedScope: false,
      clientSigned: false,
      freelancerSigned: false,
      communicationChannel: "EMAIL",
      ...initialData,
    },
  });

  const milestones = (watch("milestones") ?? []).map((milestone) => ({
    ...milestone,
    amount: Number(milestone.amount) || 0,
  }));
  const deliverables = watch("deliverables") ?? [];
  const accessResources = watch("accessResources") ?? [];
  const totalBudget = Number(watch("totalBudget")) || 0;
  const paymentType = watch("paymentType");

  const [savingStatus, setSavingStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [signError, setSignError] = useState<string | null>(null);
  const [signedAs, setSignedAs] = useState<string | null>(null);

  const { loadDraft, clearDraft } = useAutosaveDraft({ key: `project-setup-${projectId ?? "new"}`, data: watch() });

  // ── Autosave PATCH ──
  async function autosave(data: Partial<ProjectSetupData>) {
    if (!projectId) return;
    setSavingStatus("saving");
    try {
      await fetch(`/api/v1/setup/project/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      setSavingStatus("saved");
    } catch {
      setSavingStatus("error");
    }
  }

  async function onSubmit(data: ProjectSetupData) {
    if (projectId) {
      await autosave(data);
      // Advance status
      if (status === "DRAFT" && isClient) onStatusChange?.("PENDING_FREELANCER");
      if (status === "PENDING_FREELANCER" && isFreelancer) onStatusChange?.("PENDING_CLIENT");
    } else {
      // Create new
      const res = await fetch("/api/v1/setup/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create project setup");
      const created = await res.json();
      onStatusChange?.("PENDING_FREELANCER");
    }
  }

  async function handleSign() {
    setSignError(null);
    if (!projectId) return;
    try {
      const res = await fetch(`/api/v1/setup/project/${projectId}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: viewerRole }),
      });
      if (!res.ok) throw new Error("Sign failed");
      setSignedAs(viewerRole);
      if (isClient) setValue("clientSigned", true);
      else setValue("freelancerSigned", true);
      onStatusChange?.("SIGNED");
    } catch (e: any) {
      setSignError(e.message);
    }
  }

  // Dynamic list helpers
  function addDeliverable() { setValue("deliverables", [...deliverables, ""]); }
  function updateDeliverable(idx: number, val: string) {
    const updated = [...deliverables]; updated[idx] = val; setValue("deliverables", updated);
  }
  function removeDeliverable(idx: number) { setValue("deliverables", deliverables.filter((_, i) => i !== idx)); }

  function addResource() { setValue("accessResources", [...accessResources, { id: uid(), label: "", urlOrNote: "" }]); }
  function updateResource(id: string, field: "label" | "urlOrNote", val: string) {
    setValue("accessResources", accessResources.map((r) => r.id === id ? { ...r, [field]: val } : r));
  }
  function removeResource(id: string) { setValue("accessResources", accessResources.filter((r) => r.id !== id)); }

  const readOnly = !canEdit;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Project Setup</h1>
          <p className="text-sm text-slate-500 mt-1">
            Viewing as: <strong className="capitalize">{viewerRole}</strong>
          </p>
        </div>

        <StatusBanner status={status} />

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-8">
          {/* ── SECTION 1: Overview (client fills) ── */}
          <div className="card p-6">
            <SectionHeading title="Project Overview" roleTag={isClient ? "You fill this" : "Client fills this"} />
            <div className="flex flex-col gap-4">
              <FormField label="Project title" htmlFor="title" required error={errors.title}>
                <input id="title" type="text" {...register("title")} disabled={readOnly}
                  placeholder="e.g. E-commerce platform rebuild" className={inputCls(!!errors.title)} />
              </FormField>
              <FormField label="Project overview" htmlFor="overview" required error={errors.overview}
                hint="Describe the project goals, context, and expected outcomes.">
                <textarea id="overview" {...register("overview")} disabled={readOnly}
                  rows={4} placeholder="What does this project achieve?"
                  className={`${inputCls(!!errors.overview)} resize-none`} />
              </FormField>
            </div>
          </div>

          {/* ── SECTION 2: Scope & Deliverables ── */}
          <div className="card p-6">
            <SectionHeading
              title="Scope & Deliverables"
              subtitle="List every deliverable that defines project completion."
              roleTag={isClient ? "You fill this" : "Review & confirm"}
            />
            <div className="flex flex-col gap-2">
              {deliverables.map((d, idx) => (
                <div key={idx} className="flex gap-2">
                  <input type="text" value={d} onChange={(e) => updateDeliverable(idx, e.target.value)}
                    disabled={readOnly && isFreelancer}
                    placeholder={`Deliverable ${idx + 1}`}
                    className={`${inputCls()} flex-1`} />
                  {(!readOnly || isClient) && (
                    <button type="button" onClick={() => removeDeliverable(idx)}
                      className="text-red-400 hover:text-red-600 px-2" aria-label="Remove">×</button>
                  )}
                </div>
              ))}
              {(!readOnly || isClient) && (
                <button type="button" onClick={addDeliverable}
                  className="self-start rounded-lg border border-dashed border-blue-400 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 transition mt-1">
                  + Add deliverable
                </button>
              )}
            </div>
            {errors.deliverables && <p className="text-xs text-red-600 mt-2">{(errors.deliverables as any)?.message}</p>}

            {/* Freelancer confirmation */}
            {isFreelancer && (status === "PENDING_FREELANCER") && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-800 font-medium mb-3">
                  Please review the scope above and confirm you agree to the deliverables and timeline.
                </p>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                  <input type="checkbox"
                    {...register("freelancerConfirmedScope")}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                  I confirm I understand and agree to the scope and deliverables.
                </label>
              </div>
            )}
          </div>

          {/* ── SECTION 3: Timeline ── */}
          <div className="card p-6">
            <SectionHeading title="Timeline" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Start date" htmlFor="startDate" required error={errors.startDate}>
                <input id="startDate" type="date" {...register("startDate")} disabled={readOnly}
                  className={inputCls(!!errors.startDate)} />
              </FormField>
              <FormField label="Target end date" htmlFor="targetEndDate" required error={errors.targetEndDate}>
                <input id="targetEndDate" type="date" {...register("targetEndDate")} disabled={readOnly}
                  className={inputCls(!!errors.targetEndDate)} />
              </FormField>
            </div>
          </div>

          {/* ── SECTION 4: Budget & Payment ── */}
          <div className="card p-6">
            <SectionHeading title="Budget & Payment" roleTag={isClient ? "You fill this" : "Review"} />
            <div className="flex flex-col gap-4">
              <FormField label="Payment type" htmlFor="paymentType" required error={errors.paymentType}>
                <div className="flex gap-3">
                  {(["FIXED", "HOURLY"] as const).map((type) => (
                    <label key={type} className={`flex-1 cursor-pointer rounded-lg border-2 p-3 text-center text-sm font-medium transition
                      ${paymentType === type ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 hover:border-slate-300 text-slate-600"}`}>
                      <input type="radio" value={type} {...register("paymentType")} disabled={readOnly} className="sr-only" />
                      {type === "FIXED" ? "📦 Fixed" : "⏱ Hourly"}
                    </label>
                  ))}
                </div>
              </FormField>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Total budget (₹)" htmlFor="totalBudget" required error={errors.totalBudget}>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span>
                    <input id="totalBudget" type="number" {...register("totalBudget")} disabled={readOnly}
                      placeholder="0.00" min={0} step={0.01}
                      className={`${inputCls(!!errors.totalBudget)} pl-7`} />
                  </div>
                </FormField>
                {paymentType === "HOURLY" && (
                  <FormField label="Hourly rate (₹)" htmlFor="hourlyRate" error={errors.hourlyRate}>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span>
                      <input id="hourlyRate" type="number" {...register("hourlyRate")} disabled={readOnly}
                        placeholder="0.00" min={0} step={0.01}
                        className={`${inputCls(!!errors.hourlyRate)} pl-7`} />
                    </div>
                  </FormField>
                )}
              </div>
            </div>
          </div>

          {/* ── SECTION 5: Milestones (both edit) ── */}
          <div className="card p-6">
            <SectionHeading
              title="Milestones"
              subtitle={`Amounts must sum to total budget (₹${totalBudget.toFixed(2)}). Both parties can edit.`}
            />
            <MilestoneTable
              milestones={milestones}
              totalBudget={totalBudget}
              onChange={(ms) => setValue("milestones", ms, { shouldValidate: true })}
              error={(errors.milestones as any)?.message ?? (errors as any)?.milestones?.message}
              readOnly={readOnly}
            />
          </div>

          {/* ── SECTION 6: Escrow (client fills) ── */}
          <div className="card p-6">
            <SectionHeading title="Escrow Settings" roleTag={isClient ? "You fill this" : "Client fills this"} />
            <div className="flex flex-col gap-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" {...register("escrowEnabled")} disabled={!isClient || readOnly}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-700">
                  <strong>Enable escrow</strong> — Funds are held securely and released on milestone approval.
                </span>
              </label>
              <FormField label="Custom escrow terms" htmlFor="escrowTerms" error={errors.escrowTerms}>
                <textarea id="escrowTerms" {...register("escrowTerms")} disabled={!isClient || readOnly}
                  rows={2} placeholder="Any special escrow conditions…"
                  className={`${inputCls(!!errors.escrowTerms)} resize-none`} />
              </FormField>
            </div>
          </div>

          {/* ── SECTION 7: Communication ── */}
          <div className="card p-6">
            <SectionHeading title="Communication Channel" />
            <FormField label="Primary channel" htmlFor="communicationChannel" required error={errors.communicationChannel}>
              <select id="communicationChannel" {...register("communicationChannel")} disabled={readOnly}
                className={inputCls(!!errors.communicationChannel)}>
                {["EMAIL", "SLACK", "WHATSAPP", "DISCORD", "OTHER"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Channel details" htmlFor="communicationChannelDetail" className="mt-3">
              <input id="communicationChannelDetail" type="text" {...register("communicationChannelDetail")} disabled={readOnly}
                placeholder="e.g. Slack workspace link, email address…" className={inputCls()} />
            </FormField>
          </div>

          {/* ── SECTION 8: Access & Resources (client fills) ── */}
          <div className="card p-6">
            <SectionHeading title="Access & Resources" roleTag={isClient ? "You fill this" : "Review"} />
            <div className="flex flex-col gap-2">
              {accessResources.map((r) => (
                <div key={r.id} className="flex gap-2 items-center">
                  <input type="text" value={r.label} onChange={(e) => updateResource(r.id, "label", e.target.value)}
                    disabled={!isClient || readOnly} placeholder="Resource label (e.g. GitHub repo)"
                    className={`${inputCls()} flex-1`} />
                  <input type="text" value={r.urlOrNote} onChange={(e) => updateResource(r.id, "urlOrNote", e.target.value)}
                    disabled={!isClient || readOnly} placeholder="URL or note"
                    className={`${inputCls()} flex-1`} />
                  {isClient && !readOnly && (
                    <button type="button" onClick={() => removeResource(r.id)} className="text-red-400 hover:text-red-600 px-2">×</button>
                  )}
                </div>
              ))}
              {isClient && !readOnly && (
                <button type="button" onClick={addResource}
                  className="self-start rounded-lg border border-dashed border-blue-400 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 transition mt-1">
                  + Add resource
                </button>
              )}
            </div>
          </div>

          {/* ── SECTION 9: Revisions, IP, Cancellation ── */}
          <div className="card p-6">
            <SectionHeading title="Terms & Conditions" />
            <div className="flex flex-col gap-4">
              <FormField label="Revisions allowed" htmlFor="revisionsAllowed" error={errors.revisionsAllowed}>
                <input id="revisionsAllowed" type="number" {...register("revisionsAllowed")} disabled={readOnly}
                  min={0} max={20} placeholder="2" className={`${inputCls(!!errors.revisionsAllowed)} w-24`} />
              </FormField>
              <FormField label="IP ownership" htmlFor="ipOwnership" required error={errors.ipOwnership}>
                <select id="ipOwnership" {...register("ipOwnership")} disabled={readOnly}
                  className={inputCls(!!errors.ipOwnership)}>
                  <option value="CLIENT">Client owns all IP</option>
                  <option value="FREELANCER">Freelancer retains IP</option>
                  <option value="SHARED">Shared IP</option>
                </select>
              </FormField>
              <FormField label="Confidentiality notes" htmlFor="confidentialityNotes">
                <textarea id="confidentialityNotes" {...register("confidentialityNotes")} disabled={readOnly}
                  rows={2} placeholder="NDA requirements, data handling…"
                  className={`${inputCls()} resize-none`} />
              </FormField>
              <FormField label="Cancellation & dispute terms" htmlFor="cancellationTerms">
                <textarea id="cancellationTerms" {...register("cancellationTerms")} disabled={readOnly}
                  rows={2} placeholder="Conditions for cancellation, refund policy…"
                  className={`${inputCls()} resize-none`} />
              </FormField>
            </div>
          </div>

          {/* ── Save / Advance button ── */}
          {canEdit && (
            <div className="flex justify-end">
              <button type="submit" disabled={isSubmitting}
                className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2">
                {isSubmitting ? "Saving…" : status === "DRAFT" ? "Save & Send to Freelancer →" : "Save & Send to Client →"}
              </button>
            </div>
          )}
        </form>

        {/* ── SIGN-OFF SECTION ── */}
        {(status === "PENDING_CLIENT" || status === "PENDING_FREELANCER" || status === "SIGNED") && (
          <div className="card p-6">
            <SectionHeading title="Digital Sign-off" subtitle="Both parties must sign to activate the project." />
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-xs
                  ${watch("clientSigned") ? "bg-green-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                  {watch("clientSigned") ? "✓" : "○"}
                </span>
                <span className="text-sm text-slate-700">Client signed</span>
                {watch("clientSigned") && <span className="text-xs text-slate-400 ml-auto">Signed</span>}
              </div>
              <div className="flex items-center gap-3">
                <span className={`h-5 w-5 rounded-full flex items-center justify-center text-xs
                  ${watch("freelancerSigned") ? "bg-green-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                  {watch("freelancerSigned") ? "✓" : "○"}
                </span>
                <span className="text-sm text-slate-700">Freelancer signed</span>
                {watch("freelancerSigned") && <span className="text-xs text-slate-400 ml-auto">Signed</span>}
              </div>
            </div>

            {!signedAs && (
              <div className="mt-4">
                <p className="text-sm text-slate-600 mb-3">
                  By signing, you confirm you have read and agree to all terms above.
                </p>
                <button type="button" onClick={handleSign}
                  className="rounded-lg bg-green-600 px-5 py-2 text-sm font-semibold text-white hover:bg-green-700 transition focus:outline-none focus:ring-2 focus:ring-green-500">
                  ✍ Sign as {viewerRole === "client" ? "Client" : "Freelancer"}
                </button>
                {signError && <p className="text-xs text-red-600 mt-2">{signError}</p>}
              </div>
            )}

            {signedAs && (
              <div className="mt-4 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
                ✅ You have signed as <strong>{signedAs}</strong>. Waiting for the other party.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
