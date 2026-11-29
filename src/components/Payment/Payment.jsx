import React from "react";
import "./Payment.css";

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

export function Payment({ onLearnMore }) {
  return (
    <section className="ms-payment-section" id="payment">
      <div className="ms-section-inner">
        <div className="ms-payment-top">
          <div className="ms-payment-intro">
            <h2 className="ms-h2">
              Payment transparency, without pretending to be a bank.
            </h2>
            <p className="ms-lead-muted">
              We coordinate the workflow around a payment. A regulated payment
              partner moves the money. Here&apos;s exactly who does what.
            </p>
          </div>

          <ul className="ms-payment-points">
            {responsibilities.map((item) => (
              <li key={item} className="ms-payment-point">
                <span className="ms-payment-dot" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="ms-payment-flow" role="region" aria-label="Payment flow diagram">
          {flowNodes.map((node, index) => (
            <React.Fragment key={node.title}>
              <div
                className={`ms-flow-card ${
                  node.highlight ? "ms-flow-card--platform" : ""
                }`}
              >
                <span
                  className={`ms-flow-badge ${
                    node.highlight ? "ms-flow-badge--records" : ""
                  }`}
                >
                  {node.badge}
                </span>
                <h3 className="ms-flow-title">{node.title}</h3>
                <p className="ms-flow-desc">{node.desc}</p>
              </div>
              {index < flowNodes.length - 1 && (
                <div className="ms-flow-arrow" aria-hidden="true">
                  →
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="ms-payment-footer">
          <p className="ms-payment-disclaimer">
            Milestone release, refund and dispute-related payment actions depend
            on the provider&apos;s approved capabilities and applicable terms. We
            don&apos;t describe any arrangement as escrow unless it has been
            legally validated and the provider supports it.
          </p>
          <button
            type="button"
            className="ms-payment-link"
            onClick={onLearnMore}
          >
            Understand Payment Protection <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </section>
  );
}
