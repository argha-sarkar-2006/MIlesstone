import React from "react";

const trustItems = [
  {
    title: "Payment transparency",
    desc: "Who processes funds, and how payment statuses work.",
  },
  {
    title: "Data protection",
    desc: "How user information and project files are protected.",
  },
  {
    title: "Evidence integrity",
    desc: "Version history, timestamps, hashes and audit logs.",
  },
  {
    title: "Account security",
    desc: "Authentication, permissions and session protection.",
  },
  {
    title: "Dispute fairness",
    desc: "How cases are reviewed, and how to appeal.",
  },
  {
    title: "AI transparency",
    desc: "Where AI is used, and where a human must decide.",
  },
  {
    title: "Policies",
    desc: "Terms, privacy, refunds and dispute policies.",
  },
];

export default function TrustCenter() {
  return (
    <section
      id="trust-center"
      className="border-b border-gray-200 bg-white px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-11 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-[620px]">
            <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
              Trust should be visible, not just promised.
            </h2>
            <p className="text-[15.5px] leading-relaxed text-zinc-600">
              Our Trust Center documents how each part of the platform works —
              and what it doesn&apos;t do.
            </p>
          </div>

          <a
            href="#platform-preview"
            className="whitespace-nowrap rounded-full border border-zinc-300 bg-white px-4.5 py-2.5 text-[13.5px] font-medium text-gray-900 transition-colors hover:border-gray-400 hover:bg-gray-100"
          >
            Visit Trust Center
          </a>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {trustItems.map((item) => (
            <a
              key={item.title}
              href="#faq"
              className="flex items-start justify-between gap-4 rounded-xl border border-gray-200 bg-stone-50 p-6 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:bg-[#f4f4f2]"
            >
              <div>
                <h3 className="mb-1.5 text-[15px] font-semibold text-gray-900">
                  {item.title}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-zinc-600">
                  {item.desc}
                </p>
              </div>
              <span className="shrink-0 text-[14px] text-gray-400" aria-hidden="true">
                ↗
              </span>
            </a>
          ))}
        </div>

        <p className="text-[12.5px] leading-relaxed text-gray-500">
          You won&apos;t find certification badges or partner logos here until
          we can substantiate them. When we can, they&apos;ll be listed in the
          Trust Center with the evidence behind them.
        </p>
      </div>
    </section>
  );
}
