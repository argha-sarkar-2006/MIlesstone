import React from "react";
import Link from "next/link";

const plans = [
  {
    name: "Free",
    audience: "New users",
    price: "$0",
    note: "No subscription. Payment-provider fees still apply.",
    features: [
      "Basic workspace",
      "Agreements and milestones",
      "Standard dispute process",
    ],
    cta: "Get Started",
    primary: true,
  },
  {
    name: "Pro",
    audience: "Freelancers",
    price: "At launch",
    note: "Set after cost and market validation.",
    features: [
      "More active projects",
      "Evidence and verification tools",
      "Integrations",
    ],
    cta: "View Pricing",
    primary: false,
  },
  {
    name: "Business",
    audience: "Clients and teams",
    price: "At launch",
    note: "Set after cost and market validation.",
    features: [
      "Team workflows",
      "Project oversight across freelancers",
      "Reporting",
    ],
    cta: "View Pricing",
    primary: false,
  },
];

const feeDisclosures = [
  {
    title: "Platform fees",
    desc: "Shown on each plan before you commit to it.",
  },
  {
    title: "Payment-provider fees",
    desc: "Charged by the payment partner under its own terms.",
  },
  {
    title: "Taxes",
    desc: "Applied according to where you and your counterparty are based.",
  },
  {
    title: "Withdrawal or refund charges",
    desc: "Where the payment partner applies them, shown before you confirm.",
  },
  {
    title: "Project and storage limits",
    desc: "Listed per plan, with what happens when you reach them.",
  },
];

export default function Pricing() {
  return (
    <section
      id="pricing"
      className="border-b border-[#e5e4df] bg-[#f6f5f2] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-11 max-w-[620px]">
          <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            Simple pricing. No hidden surprises.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            Start free. Prices for paid plans will be published before
            they&apos;re charged — with every fee listed below.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4.5 lg:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.name}
              className="flex flex-col justify-between gap-7 rounded-2xl border border-[#e2dfd8] bg-white p-7"
            >
              <div>
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-gray-900">
                    {plan.name}
                  </span>
                  <span className="font-mono text-[11px] text-gray-500">
                    {plan.audience}
                  </span>
                </div>
                <div className="mb-2 text-[30px] font-medium tracking-tight text-gray-900">
                  {plan.price}
                </div>
                <p className="mb-5 text-[13px] leading-relaxed text-gray-500">
                  {plan.note}
                </p>
                <ul className="divide-y divide-[#f1f0ec] border-t border-[#f1f0ec]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="py-2.5 text-[13.5px] text-zinc-700">
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/register"
                className={`block w-full rounded-full px-4 py-2.5 text-center text-[13.5px] font-medium transition-colors ${
                  plan.primary
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "border border-zinc-300 bg-white text-gray-900 hover:border-gray-400 hover:bg-gray-50"
                }`}
              >
                {plan.cta}
              </Link>
            </article>
          ))}
        </div>

        <div className="rounded-2xl border border-[#e2dfd8] bg-[#eeece7] p-7">
          <h3 className="mb-5 text-[14px] font-semibold text-gray-900">
            What you may pay, on any plan
          </h3>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {feeDisclosures.map((item) => (
              <div key={item.title}>
                <div className="mb-1 text-[13.5px] font-semibold text-gray-900">
                  {item.title}
                </div>
                <p className="text-[12.5px] leading-relaxed text-zinc-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
