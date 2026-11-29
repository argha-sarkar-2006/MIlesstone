import React from "react";
import "./StagesSection.css";

const stages = [
  {
    type: "before",
    tag: "Before Work Begins",
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
      </svg>
    ),
    title: "Clear agreements before work begins.",
    text: "Every project starts with a written agreement that both parties read and accept. No assumptions, no handshake deals.",
    bullets: [
      "Scope, deliverables and deadlines defined in writing",
      "Both parties review and confirm before any work starts",
      "Milestone structure agreed upfront",
      "Requirements set before funding is confirmed",
    ],
  },
  {
    type: "during",
    tag: "During Work",
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
    title: "Evidence-backed work submissions.",
    text: "When work is submitted, it comes with structured evidence. Clients review against the agreed requirements, not personal preference.",
    bullets: [
      "Freelancer uploads deliverables with supporting evidence",
      "Submission is logged with a timestamp",
      "Client reviews against agreed acceptance criteria",
      "Revision or approval decision is recorded",
    ],
  },
  {
    type: "wrong",
    tag: "If It Goes Wrong",
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
    title: "Fair dispute review for both parties.",
    text: "When there is a genuine disagreement, both sides present their evidence. A human reviewer — not an algorithm alone — evaluates the case.",
    bullets: [
      "Either party can raise a dispute with their evidence",
      "AI organises and summarises the evidence",
      "A human reviewer evaluates and decides the outcome",
      "The process is transparent and documented",
    ],
  },
];

export function StagesSection() {
  return (
    <section className="ms-stages">
      <div className="ms-stages-inner">
        <div className="ms-stages-header">
          <div className="ms-section-label">How Milestone Works</div>
          <h2 className="ms-stages-heading">Protection at every stage of a project.</h2>
          <p className="ms-stages-desc">
            Milestone isn't just a project tool. It's a structured workspace that protects both
            sides — from the first agreement to the final payment.
          </p>
        </div>

        <div className="ms-stages-grid">
          {stages.map((s) => (
            <div key={s.type} className={`ms-stage-card ${s.type}`}>
              <div className="ms-stage-tag">{s.tag}</div>
              <div className="ms-stage-icon">{s.icon}</div>
              <h3 className="ms-stage-title">{s.title}</h3>
              <p className="ms-stage-text">{s.text}</p>
              <ul className="ms-stage-bullets">
                {s.bullets.map((b) => (
                  <li key={b} className="ms-stage-bullet">
                    <span className="ms-stage-bullet-dot" />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
