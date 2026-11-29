import React from "react";
import "./Pricing.css";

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

export function Pricing({ onGetStarted }) {
  return (
    <section className="ms-pricing-section" id="pricing">
      <div className="ms-section-inner">
        <div className="ms-pricing-header">
          <h2 className="ms-h2">Simple pricing. No hidden surprises.</h2>
          <p className="ms-lead-muted">
            Start free. Prices for paid plans will be published before
            they&apos;re charged — with every fee listed below.
          </p>
        </div>

        <div className="ms-pricing-grid">
          {plans.map((plan) => (
            <article key={plan.name} className="ms-pricing-card">
              <div className="ms-pricing-card__top">
                <div className="ms-pricing-card__head">
                  <span className="ms-pricing-card__name">{plan.name}</span>
                  <span className="ms-pricing-card__aud">{plan.audience}</span>
                </div>

                <div className="ms-pricing-card__price">{plan.price}</div>
                <p className="ms-pricing-card__note">{plan.note}</p>

                <ul className="ms-pricing-card__list">
                  {plan.features.map((feat) => (
                    <li key={feat} className="ms-pricing-card__item">
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                className={`ms-pricing-btn ${
                  plan.primary
                    ? "ms-pricing-btn--primary"
                    : "ms-pricing-btn--outline"
                }`}
                onClick={onGetStarted}
              >
                {plan.cta}
              </button>
            </article>
          ))}
        </div>

        <div className="ms-fees-box">
          <h3 className="ms-fees-title">What you may pay, on any plan</h3>
          <div className="ms-fees-grid">
            {feeDisclosures.map((item) => (
              <div key={item.title} className="ms-fee-item">
                <div className="ms-fee-item__title">{item.title}</div>
                <p className="ms-fee-item__desc">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
