import React from "react";
import "./HowItWorks.css";

const steps = [
  {
    num: 1,
    title: "Create your workspace",
    actor: "Either party",
    desc: "One person creates a project and invites the other party.",
  },
  {
    num: 2,
    title: "Define the agreement",
    actor: "Both parties",
    desc: "Add scope, deadlines, milestones, payment terms and revision limits.",
  },
  {
    num: 3,
    title: "Confirm requirements",
    actor: "Both parties",
    desc: "Both parties approve the acceptance criteria before work starts.",
  },
  {
    num: 4,
    title: "Fund the milestone",
    actor: "Client",
    desc: "Process payment through the integrated payment provider under its supported arrangement.",
  },
  {
    num: 5,
    title: "Submit and review work",
    actor: "Freelancer, then client",
    desc: "The freelancer submits deliverables; the client approves, requests revisions or raises a concern.",
  },
  {
    num: 6,
    title: "Complete the milestone",
    actor: "Payment partner",
    desc: "Payment settlement follows the agreed workflow and the payment provider's permitted process. Disputes follow the review procedure.",
  },
];

export function HowItWorks({ onExplore }) {
  return (
    <section className="ms-hiw-section" id="how-it-works">
      <div className="ms-section-inner ms-hiw-layout">
        <div className="ms-hiw-left">
          <h2 className="ms-h2">How it works</h2>
          <p className="ms-lead-muted">
            Six steps, the same for every project. Each one shows who acts, so
            nobody has to guess whose turn it is.
          </p>
          <button
            type="button"
            className="ms-hiw-cta"
            onClick={onExplore}
          >
            Explore How It Works
          </button>
        </div>

        <div className="ms-hiw-right">
          {steps.map((step) => (
            <div key={step.num} className="ms-hiw-step">
              <div className="ms-hiw-step__num">{step.num}</div>
              <div className="ms-hiw-step__body">
                <div className="ms-hiw-step__head">
                  <h3 className="ms-hiw-step__title">{step.title}</h3>
                  <span className="ms-hiw-step__actor">{step.actor}</span>
                </div>
                <p className="ms-hiw-step__desc">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
