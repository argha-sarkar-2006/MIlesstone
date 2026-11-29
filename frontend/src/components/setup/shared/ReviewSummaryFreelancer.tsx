import React from "react";
import type { FreelancerSetupData } from "../../../schemas/freelancerSetup";

interface ReviewSummaryFreelancerProps {
  data: Partial<FreelancerSetupData>;
  onEdit: (step: number) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
}

function Section({
  title,
  stepIdx,
  onEdit,
  children,
}: {
  title: string;
  stepIdx: number;
  onEdit: (step: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-slate-100 pb-4 mb-4 last:border-0 last:mb-0 last:pb-0">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
        <button
          type="button"
          onClick={() => onEdit(stepIdx)}
          className="text-xs text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-400 rounded"
        >
          Edit
        </button>
      </div>
      <div className="text-sm text-slate-600 space-y-0.5">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="flex gap-2">
      <span className="text-slate-400 w-32 shrink-0">{label}</span>
      <span className="text-slate-800 font-medium">{value ?? "—"}</span>
    </div>
  );
}

export function ReviewSummaryFreelancer({
  data,
  onEdit,
  onSubmit,
  isSubmitting,
}: ReviewSummaryFreelancerProps) {
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-800 mb-1">Review your profile</h2>
      <p className="text-sm text-slate-500 mb-6">
        Check everything below before submitting. Click "Edit" to go back to any section.
      </p>

      <Section title="Basics" stepIdx={0} onEdit={onEdit}>
        {data.photoUrl && (
          <img
            src={data.photoUrl}
            alt="Profile"
            className="h-16 w-16 rounded-full object-cover mb-2 border border-slate-200"
          />
        )}
        <Row label="Name" value={data.fullName} />
        <Row label="Headline" value={data.headline} />
        <Row label="Location" value={data.location} />
        <Row label="Languages" value={data.languages?.join(", ")} />
        {data.bio && (
          <div className="mt-1">
            <span className="text-slate-400 text-xs uppercase tracking-wide">Bio</span>
            <p className="text-slate-700 mt-0.5 text-sm leading-relaxed">{data.bio}</p>
          </div>
        )}
      </Section>

      <Section title="Skills" stepIdx={1} onEdit={onEdit}>
        <Row label="Category" value={data.category} />
        <Row label="Skills" value={data.skills?.join(", ")} />
        <Row label="Level" value={data.experienceLevel} />
      </Section>

      <Section title="Portfolio" stepIdx={2} onEdit={onEdit}>
        {(!data.projects || data.projects.length === 0) ? (
          <span className="text-slate-400 italic">Skipped</span>
        ) : (
          data.projects.map((p, i) => (
            <div key={i} className="text-sm">
              <strong>{p.title}</strong>
              {p.link && (
                <a href={p.link} target="_blank" rel="noreferrer" className="ml-2 text-blue-500 text-xs underline">
                  Link
                </a>
              )}
              {p.description && <p className="text-slate-500">{p.description}</p>}
            </div>
          ))
        )}
        {data.githubUrl && <Row label="GitHub" value={data.githubUrl} />}
        {data.behanceUrl && <Row label="Behance" value={data.behanceUrl} />}
      </Section>

      <Section title="Pricing & Availability" stepIdx={3} onEdit={onEdit}>
        <Row label="Rate type" value={data.rateType} />
        <Row label="Rate" value={data.rateAmount ? `₹${data.rateAmount}` : undefined} />
        <Row label="Weekly hours" value={data.weeklyHours} />
        <Row label="Start date" value={data.startDate} />
        <Row label="Timezone" value={data.timezone} />
      </Section>

      <Section title="Verification" stepIdx={4} onEdit={onEdit}>
        {data.verificationIdUrl ? (
          <span className="text-green-600">✓ ID document uploaded</span>
        ) : (
          <span className="text-slate-400 italic">Skipped</span>
        )}
      </Section>

      <Section title="Payout" stepIdx={5} onEdit={onEdit}>
        <Row label="Method" value={data.payoutMethod} />
      </Section>

      <Section title="Agreements" stepIdx={6} onEdit={onEdit}>
        <Row label="Terms" value={data.termsAccepted ? "Accepted" : "Not accepted"} />
        <Row label="Code of conduct" value={data.conductAccepted ? "Accepted" : "Not accepted"} />
        <Row label="Escrow policy" value={data.escrowAccepted ? "Accepted" : "Not accepted"} />
      </Section>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="rounded-lg bg-green-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50 transition focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
        >
          {isSubmitting ? "Submitting…" : "Submit Profile →"}
        </button>
      </div>
    </div>
  );
}
