import React from "react";
import "./HowItWorks.css";

const steps = [
  {
    num: "1",
    title: "Create your workspace.",
    desc: "The project admin creates a workspace and sets up the project. They invite the client and the freelancer using a unique link.",
    party: "admin",
    partyLabel: "Admin",
  },
  {
    num: "2",
    title: "Define the agreement.",
    desc: "The admin drafts the agreement — including the project scope, milestone structure, payment amounts and acceptance criteria for each milestone.",
    party: "admin",
    partyLabel: "Admin",
  },
  {
    num: "3",
    title: "Confirm requirements.",
    desc: "Both the client and the freelancer review the agreement. Each party confirms they understand and accept the terms before any work begins.",
    party: "both",
    partyLabel: "Both parties",
  },
  {
    num: "4",
    title: "Fund the milestone.",
    desc: "The client confirms the payment arrangement for the first milestone through the platform's regulated payment partner. Funding is confirmed before work starts.",
    party: "client",
    partyLabel: "Client",
  },
  {
    num: "5",
    title: "Submit and review work.",
    desc: "The freelancer submits their work with supporting evidence. The client reviews against the agreed acceptance criteria and approves, requests a revision, or raises a concern.",
    party: "both",
    partyLabel: "Both parties",
  },
  {
    num: "6",
    title: "Complete the milestone.",
    desc: "When the client approves, the milestone is marked complete and payment is released to the freelancer through the regulated payment partner.",
    party: "both",
    partyLabel: "Both parties",
  },
];

export function HowItWorks() {
  return (
    <section className="ms-hiw" id="how-it-works">
      <div className="ms-hiw-inner">
        <div className="ms-hiw-header">
          <div className="ms-section-label">How It Works</div>
          <h2 className="ms-hiw-heading">Six steps from agreement to payment.</h2>
          <p className="ms-hiw-desc">
            Every project follows the same structured process — clear at every step,
            with a defined role for each party.
          </p>
        </div>

        <div className="ms-hiw-steps">
          {steps.map((step) => (
            <div key={step.num} className="ms-hiw-step">
              <div className="ms-hiw-step-num">{step.num}</div>
              <h3 className="ms-hiw-step-title">{step.title}</h3>
              <p className="ms-hiw-step-desc">{step.desc}</p>
              <span className={`ms-hiw-step-party ${step.party}`}>
                <span className="ms-hiw-step-party-dot" />
                {step.partyLabel}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
