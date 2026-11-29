import React from "react";
import "./SolutionSection.css";

const solutionStages = [
  "Agreements",
  "Milestones",
  "Work Verification",
  "Payment Coordination",
  "Fair Dispute Resolution",
];

const cards = [
  {
    num: "01",
    title: "Agreements",
    desc: "Both parties review and accept a written agreement before any work begins. Scope, deliverables, deadlines and payment terms are defined and locked.",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" />
      </svg>
    ),
  },
  {
    num: "02",
    title: "Milestones",
    desc: "Work is broken into milestones with individual requirements and payment amounts. Each milestone is reviewed and confirmed independently.",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
  {
    num: "03",
    title: "Work Verification",
    desc: "Submissions are reviewed against agreed acceptance criteria. The process checks authenticity, completeness and requirement coverage.",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    num: "04",
    title: "Payment Coordination",
    desc: "Payments are processed through a regulated payment partner. Milestone coordinates the process but does not independently hold customer funds.",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
      </svg>
    ),
  },
  {
    num: "05",
    title: "Fair Dispute Resolution",
    desc: "If a genuine disagreement arises, both parties submit their evidence. AI organises the evidence. A human reviewer evaluates and decides the outcome.",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M18 8h1a4 4 0 0 1 0 8h-1" /><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" /><line x1="6" y1="1" x2="6" y2="4" /><line x1="10" y1="1" x2="10" y2="4" /><line x1="14" y1="1" x2="14" y2="4" />
      </svg>
    ),
  },
];

export function SolutionSection() {
  return (
    <section className="ms-solution" id="solution">
      <div className="ms-solution-inner">
        <div className="ms-solution-header">
          <div className="ms-solution-label">The Solution</div>
          <h2 className="ms-solution-heading">One workspace. Both sides. The same record.</h2>
          <p className="ms-solution-desc">
            Milestone connects every stage of a freelance project — from the first agreement
            to the final payment — in a single, transparent workspace.
          </p>
        </div>

        {/* Stage pills */}
        <div className="ms-solution-stages">
          {solutionStages.map((stage, i) => (
            <div key={stage} className="ms-solution-stage">
              <div className="ms-solution-stage-pill">
                <span className="ms-solution-stage-num">{i + 1}</span>
                <span className="ms-solution-stage-label">{stage}</span>
              </div>
              {i < solutionStages.length - 1 && <div className="ms-solution-arrow" />}
            </div>
          ))}
        </div>

        {/* Detail cards */}
        <div className="ms-solution-cards">
          {cards.map((c) => (
            <div key={c.num} className="ms-solution-card">
              <div className="ms-solution-card-icon">{c.icon}</div>
              <div className="ms-solution-card-num">{c.num}</div>
              <div className="ms-solution-card-title">{c.title}</div>
              <div className="ms-solution-card-desc">{c.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
