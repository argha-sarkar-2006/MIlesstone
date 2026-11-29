import React from "react";
import "./Dispute.css";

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
    tone: "green",
  },
  {
    req: "Login functionality",
    detail: "Code submitted · no test account provided",
    status: "Evidence incomplete",
    tone: "amber",
  },
  {
    req: "Admin dashboard",
    detail: "Delivered Apr 9 · not yet reviewed by client",
    status: "Submitted",
    tone: "neutral",
  },
  {
    req: "Mobile navigation",
    detail: "Parties disagree on scope wording",
    status: "Needs review",
    tone: "amber",
  },
];

export function Dispute({ onExplore }) {
  return (
    <section className="ms-dispute-section" id="disputes">
      <div className="ms-section-inner">
        <div className="ms-dispute-header">
          <h2 className="ms-h2">
            Disagreements should be resolved with evidence, not assumptions.
          </h2>
          <p className="ms-lead-muted">
            Either side can raise a dispute, and both sides are heard before
            anyone looks at the case.
          </p>
        </div>

        <div className="ms-dispute-layout">
          <div className="ms-dispute-steps">
            {disputeSteps.map((step, idx) => (
              <div key={step} className="ms-dispute-step">
                <span className="ms-dispute-step__num">{idx + 1}</span>
                <p className="ms-dispute-step__text">{step}</p>
              </div>
            ))}

            <button
              type="button"
              className="ms-dispute-link"
              onClick={onExplore}
            >
              See How Disputes Work <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="ms-dispute-report">
            <div className="ms-report-head">
              <div>
                <div className="ms-report-case">Case DR-2041 · Milestone 02</div>
                <div className="ms-report-title">Evidence report</div>
              </div>
              <span className="ms-report-status">
                <span className="ms-report-status__dot" />
                Under human review
              </span>
            </div>

            <div className="ms-report-table">
              <div className="ms-report-cols">
                <span>Requirement</span>
                <span>Result</span>
              </div>

              {reportRows.map((row) => (
                <div key={row.req} className="ms-report-row">
                  <div>
                    <div className="ms-report-row__title">{row.req}</div>
                    <div className="ms-report-row__detail">{row.detail}</div>
                  </div>
                  <span className={`ms-report-pill ms-report-pill--${row.tone}`}>
                    {row.status}
                  </span>
                </div>
              ))}
            </div>

            <div className="ms-report-foot">
              <div className="ms-report-note">
                <div className="ms-report-note__label">AI organised</div>
                <p className="ms-report-note__text">
                  Matched 2 statements, 14 files and the signed scope to each
                  requirement.
                </p>
              </div>
              <div className="ms-report-note">
                <div className="ms-report-note__label">Reviewer decides</div>
                <p className="ms-report-note__text">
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
