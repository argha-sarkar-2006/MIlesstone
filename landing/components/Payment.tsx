import React from "react";

const responsibilities = [
  "Payments are processed through an appropriate regulated payment partner.",
  "The platform does not independently hold customer funds.",
  "You can view payment status and transaction references at any time.",
  "Every payment event is recorded alongside the milestone it belongs to.",
];

const flowNodes = [
  {
    badge: "funds",
    title: "Client",
    desc: "Initiates the milestone payment.",
    highlight: false,
  },
  {
    badge: "funds",
    title: "Regulated payment partner",
    desc: "Processes funds under its approved arrangement.",
    highlight: false,
  },
  {
    badge: "records only",
    title: "Platform",
    desc: "Manages the agreement, evidence and workflow status.",
    highlight: true,
  },
  {
    badge: "funds",
    title: "Settlement",
    desc: "Handled by the payment partner, according to the agreed terms.",
    highlight: false,
  },
];

export default function Payment() {
  return (
    <section
      id="payment"
      className="border-b border-gray-200 bg-white px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-12 grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
          <div>
            <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
              Payment transparency, without pretending to be a bank.
            </h2>
            <p className="text-[15.5px] leading-relaxed text-zinc-600">
              We coordinate the workflow around a payment. A regulated payment
              partner moves the money. Here&apos;s exactly who does what.
            </p>
          </div>

          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {responsibilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 py-3.5 text-[14px] leading-relaxed text-zinc-700"
              >
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          className="mb-7 grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]"
          role="region"
          aria-label="Payment flow diagram"
        >
          {flowNodes.map((node, index) => (
            <React.Fragment key={node.title}>
              <div
                className={`flex flex-col gap-2 rounded-xl border p-5 ${
                  node.highlight
                    ? "border-amber-200/80 bg-[#fcfaf5]"
                    : "border-gray-200 bg-[#f9f9f8]"
                }`}
              >
                <span
                  className={`font-mono text-[11px] ${
                    node.highlight
                      ? "font-semibold text-amber-700"
                      : "text-gray-500"
                  }`}
                >
                  {node.badge}
                </span>
                <h3 className="text-[15px] font-semibold text-gray-900">
                  {node.title}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-zinc-600">
                  {node.desc}
                </p>
              </div>
              {index < flowNodes.length - 1 && (
                <div
                  className="flex rotate-90 items-center justify-center py-1 text-gray-400 lg:rotate-0 lg:py-0"
                  aria-hidden="true"
                >
                  →
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <p className="max-w-[740px] text-[12.5px] leading-relaxed text-gray-500">
            Milestone release, refund and dispute-related payment actions depend
            on the provider&apos;s approved capabilities and applicable terms. We
            don&apos;t describe any arrangement as escrow unless it has been
            legally validated and the provider supports it.
          </p>
          <a
            href="#disputes"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            Understand Payment Protection <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </section>
  );
}
