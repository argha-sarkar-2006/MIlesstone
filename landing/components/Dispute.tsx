import React from "react";

const disputeSteps = [
  "Either party raises a dispute.",
  "Both parties provide their statements and supporting evidence.",
  "AI organises the contract, submissions and claims.",
  "A human reviewer evaluates the case.",
  "The platform communicates the decision and available next steps.",
  "Payment-related outcomes are carried out only where supported by the payment arrangement and applicable terms.",
];

const reportRows = [
  {
    req: "Responsive homepage",
    detail: "3 breakpoints tested · screenshots attached",
    status: "Verified",
    pillClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  {
    req: "Login functionality",
    detail: "Code submitted · no test account provided",
    status: "Evidence incomplete",
    pillClass: "border-amber-200 bg-amber-50 text-amber-700",
  },
  {
    req: "Admin dashboard",
    detail: "Delivered Apr 9 · not yet reviewed by client",
    status: "Submitted",
    pillClass: "border-gray-200 bg-gray-100 text-gray-700",
  },
  {
    req: "Mobile navigation",
    detail: "Parties disagree on scope wording",
    status: "Needs review",
    pillClass: "border-amber-200 bg-amber-50 text-amber-700",
  },
];

export default function Dispute() {
  return (
    <section
      id="disputes"
      className="border-b border-[#e5e4df] bg-[#f6f5f2] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-12 max-w-[680px]">
          <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            Disagreements should be resolved with evidence, not assumptions.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            Either side can raise a dispute, and both sides are heard before
            anyone looks at the case.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-12">
          <div>
            <div className="divide-y divide-[#e2dfd8] border-y border-[#e2dfd8]">
              {disputeSteps.map((step, idx) => (
                <div key={step} className="flex items-start gap-4 py-4">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-white text-[11.5px] font-semibold text-gray-900">
                    {idx + 1}
                  </span>
                  <p className="text-[14.5px] leading-relaxed text-zinc-800">
                    {step}
                  </p>
                </div>
              ))}
            </div>

            <a
              href="#trust-center"
              className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              See How Disputes Work <span aria-hidden="true">→</span>
            </a>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#e2dfd8] bg-white shadow-sm">
            <div className="flex flex-col items-start justify-between gap-3 border-b border-[#eceae4] px-6 py-5 sm:flex-row sm:items-center">
              <div>
                <div className="mb-1 font-mono text-[11.5px] text-gray-500">
                  Case DR-2041 · Milestone 02
                </div>
                <div className="text-[16px] font-semibold text-gray-900">
                  Evidence report
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[12px] font-medium text-amber-700">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                Under human review
              </span>
            </div>

            <div className="px-6">
              <div className="flex justify-between pb-2 pt-3 font-mono text-[11px] uppercase tracking-wider text-gray-400">
                <span>Requirement</span>
                <span>Result</span>
              </div>
              <div className="divide-y divide-[#f1f0ec]">
                {reportRows.map((row) => (
                  <div
                    key={row.req}
                    className="flex flex-col items-start justify-between gap-2 py-3.5 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div>
                      <div className="mb-0.5 text-[14px] font-semibold text-gray-900">
                        {row.req}
                      </div>
                      <div className="text-[12.5px] text-gray-500">
                        {row.detail}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium ${row.pillClass}`}
                    >
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#eceae4] bg-[#faf9f7] px-6 py-4.5 sm:grid-cols-2">
              <div>
                <div className="mb-1 font-mono text-[11px] font-semibold text-blue-600">
                  AI organised
                </div>
                <p className="text-[12.5px] leading-relaxed text-zinc-600">
                  Matched 2 statements, 14 files and the signed scope to each
                  requirement.
                </p>
              </div>
              <div>
                <div className="mb-1 font-mono text-[11px] font-semibold text-blue-600">
                  Reviewer decides
                </div>
                <p className="text-[12.5px] leading-relaxed text-zinc-600">
                  A human reviewer evaluates the case. AI never decides who
                  receives money.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
