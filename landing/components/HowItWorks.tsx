import React from "react";

const steps = [
  {
    num: 1,
    title: "Create your workspace",
    actor: "Either party",
    desc: "One person creates a project and invites the other party.",
  },
  {
    num: 2,
    title: "Define the agreement",
    actor: "Both parties",
    desc: "Add scope, deadlines, milestones, payment terms and revision limits.",
  },
  {
    num: 3,
    title: "Confirm requirements",
    actor: "Both parties",
    desc: "Both parties approve the acceptance criteria before work starts.",
  },
  {
    num: 4,
    title: "Fund the milestone",
    actor: "Client",
    desc: "Process payment through the integrated payment provider under its supported arrangement.",
  },
  {
    num: 5,
    title: "Submit and review work",
    actor: "Freelancer, then client",
    desc: "The freelancer submits deliverables; the client approves, requests revisions or raises a concern.",
  },
  {
    num: 6,
    title: "Complete the milestone",
    actor: "Payment partner",
    desc: "Payment settlement follows the agreed workflow and the payment provider's permitted process. Disputes follow the review procedure.",
  },
];

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="border-b border-[#e5e4df] bg-[#f6f5f2] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto grid max-w-[1120px] grid-cols-1 items-start gap-10 lg:grid-cols-[340px_1fr] lg:gap-16">
        <div className="lg:sticky lg:top-24">
          <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            How it works
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            Six steps, the same for every project. Each one shows who acts, so
            nobody has to guess whose turn it is.
          </p>
          <a
            href="#for-freelancers"
            className="mt-6 inline-block rounded-full border border-zinc-300 bg-white px-4.5 py-2 text-[13px] font-medium text-gray-900 transition-colors hover:border-gray-400 hover:bg-gray-100"
          >
            Explore How It Works
          </a>
        </div>

        <div className="divide-y divide-[#e2dfd8] border-y border-[#e2dfd8]">
          {steps.map((step) => (
            <div key={step.num} className="flex gap-5 py-5.5">
              <div className="mt-0.5 flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-white text-[12.5px] font-semibold text-gray-900">
                {step.num}
              </div>
              <div className="flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
                  <h3 className="text-[16px] font-semibold text-gray-900">
                    {step.title}
                  </h3>
                  <span className="rounded-full border border-[#dcd9d0] bg-[#eae8e2] px-2 py-0.5 font-mono text-[11px] text-zinc-600">
                    {step.actor}
                  </span>
                </div>
                <p className="text-[14.5px] leading-relaxed text-zinc-600">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
