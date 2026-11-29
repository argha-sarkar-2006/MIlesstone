import React from "react";
import "./ProblemSection2.css";

const freelancerProblems = [
  {
    title: "You delivered. The client disappeared.",
    desc: "Work is complete but the client stops responding. Without a structured review process, there is no path to payment.",
  },
  {
    title: "Requirements changed mid-project.",
    desc: "Scope grows through chat messages. Without a written agreement, it's impossible to prove what was originally agreed.",
  },
  {
    title: "Your evidence doesn't hold up.",
    desc: "Screenshots and email threads are weak evidence. A timestamped, structured submission changes the conversation.",
  },
  {
    title: "Disputes feel one-sided.",
    desc: "Without a neutral process, raising a dispute often means losing the client. Fair resolution needs structure, not luck.",
  },
];

const clientProblems = [
  {
    title: "You paid. The work was never delivered.",
    desc: "Upfront payments for freelance work carry real risk. Without milestone controls, you have no recourse if work doesn't arrive.",
  },
  {
    title: "You can't tell if work meets the requirements.",
    desc: "Deliverables arrive without context. It's hard to review fairly when you don't have the agreed requirements in front of you.",
  },
  {
    title: "Quality disputes get personal.",
    desc: "Disagreements about quality become arguments. A structured verification process keeps both sides focused on the evidence.",
  },
  {
    title: "No record of what was agreed.",
    desc: "Chat-based agreements vanish. When something goes wrong, there's no document to refer to that both parties accepted.",
  },
];

const WarningIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

function ProblemCol({ type, eyebrow, title, subtitle, icon, items }) {
  return (
    <div className={`ms-problem-col ${type}`}>
      <div className="ms-problem-col-icon">{icon}</div>
      <div className="ms-problem-col-eyebrow">{eyebrow}</div>
      <h3 className="ms-problem-col-title">{title}</h3>
      <p className="ms-problem-col-subtitle">{subtitle}</p>
      <div className="ms-problem-items">
        {items.map((item) => (
          <div key={item.title} className="ms-problem-item">
            <div className="ms-problem-item-icon"><WarningIcon /></div>
            <div>
              <div className="ms-problem-item-title">{item.title}</div>
              <div className="ms-problem-item-desc">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProblemSection2() {
  return (
    <section className="ms-problem" id="problem">
      <div className="ms-problem-inner">
        <div className="ms-problem-header">
          <div className="ms-section-label">The Problem</div>
          <h2 className="ms-problem-heading">Both sides deserve protection.</h2>
          <p className="ms-problem-desc">
            Freelance projects still run on trust and hope. When something goes wrong,
            neither side has the protection they need. Milestone changes that.
          </p>
        </div>

        <div className="ms-problem-cols">
          <ProblemCol
            type="freelancer"
            eyebrow="If you deliver the work"
            title="For Freelancers"
            subtitle="You're exposed when clients don't respond, change requirements, or dispute quality without evidence."
            icon={
              <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
              </svg>
            }
            items={freelancerProblems}
          />
          <ProblemCol
            type="client"
            eyebrow="If you pay for the work"
            title="For Clients"
            subtitle="You're exposed when freelancers disappear, deliverables don't match expectations, or agreements are informal."
            icon={
              <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
              </svg>
            }
            items={clientProblems}
          />
        </div>
      </div>
    </section>
  );
}
