import React from "react";

const problemColumns = [
  {
    title: "If you deliver the work",
    items: [
      "Completed work, but payment is delayed.",
      "Client changes requirements after work starts.",
      "No clear proof of what was originally agreed.",
      "Disputes become personal arguments.",
    ],
  },
  {
    title: "If you pay for the work",
    items: [
      "Paid for work that did not meet expectations.",
      "Unclear deliverables and deadlines.",
      "Difficult to track project progress.",
      "No structured way to request revisions.",
    ],
  },
];

export default function Problem() {
  return (
    <section
      id="problem"
      className="border-b border-[#e5e3dc] bg-[#f5f4f0] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 max-w-[600px]">
          <h2 className="mb-3.5 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            Both sides deserve protection.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            Most working relationships don&apos;t fail because someone set out to
            cheat. They fail when nobody wrote down what was agreed.
          </p>
        </div>

        <div className="mb-14 grid grid-cols-1 gap-5 md:grid-cols-2">
          {problemColumns.map((col) => (
            <div
              key={col.title}
              className="rounded-xl border border-[#e2dfd7] bg-[#eceae4] p-6 sm:p-7"
            >
              <h3 className="mb-4 text-[13.5px] font-semibold tracking-tight text-gray-900">
                {col.title}
              </h3>
              <ul className="divide-y divide-[#dfdcd3] border-t border-[#dfdcd3]">
                {col.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 py-3.5 text-[14px] leading-relaxed text-zinc-700"
                  >
                    <span className="shrink-0 text-gray-400" aria-hidden="true">
                      —
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="py-2 text-center text-[20px] font-normal leading-snug tracking-[-0.02em] text-zinc-900 sm:text-[24px]">
          The problem isn&apos;t always a lack of trust.
          <br />
          <span className="text-gray-500">
            Sometimes, it&apos;s a lack of structure.
          </span>
        </p>
      </div>
    </section>
  );
}
