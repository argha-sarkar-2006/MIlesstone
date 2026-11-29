import React from "react";
import "./TrustCenter.css";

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

export function TrustCenter({ onVisitTrust }) {
  return (
    <section className="ms-trust-section" id="trust-center">
      <div className="ms-section-inner">
        <div className="ms-trust-header">
          <div className="ms-trust-header__copy">
            <h2 className="ms-h2">
              Trust should be visible, not just promised.
            </h2>
            <p className="ms-lead-muted">
              Our Trust Center documents how each part of the platform works —
              and what it doesn&apos;t do.
            </p>
          </div>

          <button
            type="button"
            className="ms-trust-btn"
            onClick={onVisitTrust}
          >
            Visit Trust Center
          </button>
        </div>

        <div className="ms-trust-grid">
          {trustItems.map((item) => (
            <button
              key={item.title}
              type="button"
              className="ms-trust-card"
              onClick={onVisitTrust}
            >
              <div className="ms-trust-card__body">
                <h3 className="ms-trust-card__title">{item.title}</h3>
                <p className="ms-trust-card__desc">{item.desc}</p>
              </div>
              <span className="ms-trust-card__arrow" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>

        <p className="ms-trust-footnote">
          You won&apos;t find certification badges or partner logos here until
          we can substantiate them. When we can, they&apos;ll be listed in the
          Trust Center with the evidence behind them.
        </p>
      </div>
    </section>
  );
}
