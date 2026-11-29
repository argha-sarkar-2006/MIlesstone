import React from "react";
import "./UserBenefits.css";

const freelancerPoints = [
  "Document the original project scope.",
  "Record approved scope changes.",
  "Submit work with timestamps and evidence.",
  "Track client reviews and revision requests.",
  "Access a defined dispute process.",
  "See payment status and relevant transaction references.",
];

const clientPoints = [
  "Define measurable deliverables.",
  "Set milestones and deadlines.",
  "Review submitted files and evidence.",
  "Request revisions against agreed criteria.",
  "Track project progress.",
  "Raise disputes with supporting information.",
];

export function UserBenefits({ onGetStarted }) {
  return (
    <section className="ms-benefits-section" id="for-freelancers">
      <div className="ms-section-inner">
        <div className="ms-benefits-header">
          <h2 className="ms-h2">Same rules. Read from either side.</h2>
          <p className="ms-lead-muted">
            Neither side gets a stronger version of the platform. You each see
            the same agreement, the same evidence and the same history.
          </p>
        </div>

        <div className="ms-benefits-grid">
          <article className="ms-benefit-card">
            <span className="ms-benefit-eyebrow">For freelancers</span>
            <h3 className="ms-benefit-title">
              Focus on your work. Keep your agreements clear.
            </h3>

            <ul className="ms-benefit-list">
              {freelancerPoints.map((point) => (
                <li key={point} className="ms-benefit-item">
                  {point}
                </li>
              ))}
            </ul>

            <p className="ms-benefit-note">
              You shouldn&apos;t have to rely entirely on verbal promises to
              prove what you agreed to deliver.
            </p>
          </article>

          <article className="ms-benefit-card" id="for-clients">
            <span className="ms-benefit-eyebrow">For clients</span>
            <h3 className="ms-benefit-title">
              Know what you&apos;re paying for before approving the work.
            </h3>

            <ul className="ms-benefit-list">
              {clientPoints.map((point) => (
                <li key={point} className="ms-benefit-item">
                  {point}
                </li>
              ))}
            </ul>

            <p className="ms-benefit-note">
              You should have a clear understanding of what you&apos;re receiving
              before approving a milestone.
            </p>
          </article>
        </div>

        <div className="ms-benefits-actions">
          <div className="ms-benefits-buttons">
            <button
              type="button"
              className="ms-benefits-btn ms-benefits-btn--blue"
              onClick={onGetStarted}
            >
              Protect My Work
            </button>
            <button
              type="button"
              className="ms-benefits-btn ms-benefits-btn--outline"
              onClick={onGetStarted}
            >
              Protect My Project
            </button>
          </div>
          <p className="ms-benefits-footnote">
            Both lead to the same sign-up. You choose your role once you&apos;re in.
          </p>
        </div>
      </div>
    </section>
  );
}
