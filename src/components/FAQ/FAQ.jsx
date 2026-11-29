import React, { useState } from "react";
import "./FAQ.css";

const faqItems = [
  {
    q: "Is this a freelancing marketplace?",
    a: "No. There are no listings, bids or profiles to browse. It's a workspace for a working relationship you already have, or are about to start.",
  },
  {
    q: "Do I need to find clients or freelancers here?",
    a: "No. Bring your own client or freelancer. Milestone is built for parties who have already agreed to work together and want clear structure.",
  },
  {
    q: "Can I invite someone I already work with?",
    a: "Yes. Either party can create a project workspace and send an invite link to the other person to review and confirm the agreement.",
  },
  {
    q: "How are payments processed?",
    a: "Payments are processed through an appropriate regulated payment partner under its approved arrangement and terms. Milestone records status and transaction references alongside each milestone.",
  },
  {
    q: "Does the platform directly hold money?",
    a: "No. Milestone is not a bank or payment institution and does not independently hold customer funds.",
  },
  {
    q: "What happens if a freelancer doesn't deliver?",
    a: "If a deadline passes without agreed deliverables, either party can raise a dispute. Both sides submit evidence, and a human reviewer evaluates the case against the agreed criteria.",
  },
  {
    q: "What happens if a client refuses to approve completed work?",
    a: "The freelancer can point to timestamped submissions and verification records. If the parties cannot resolve it directly, a human reviewer evaluates the submitted work against the signed scope.",
  },
  {
    q: "How does work verification function?",
    a: "Every submission passes through three layers in order: L1 Authenticity (timestamped files, commits or links), L2 Completeness (matched to agreed deliverables), and L3 Requirements (measurable acceptance criteria).",
  },
  {
    q: "Does AI make the final dispute decision?",
    a: "No. AI helps organise the contract, submissions, statements and claims into a structured report. A human reviewer always evaluates the case and makes the decision.",
  },
  {
    q: "Can I use the platform for design, video, writing and marketing work?",
    a: "Yes. Any work that can be described with deliverables and measurable acceptance criteria in an agreement can be tracked and verified.",
  },
  {
    q: "Can we change the agreement after starting?",
    a: "Yes. Scope changes can be proposed and recorded as a new version. Both parties must approve the updated terms so the record stays aligned.",
  },
  {
    q: "How are personal and project files protected?",
    a: "Access is scoped by project permissions, sessions are authenticated, and uploaded evidence is stored with version history, timestamps and integrity hashes.",
  },
  {
    q: "What happens if we disagree with a review decision?",
    a: "Our Trust Center documents how cases are reviewed and the available appeal steps when new evidence or a procedural concern exists.",
  },
  {
    q: "What are the platform and payment fees?",
    a: "The Free plan has $0 subscription. Paid plan pricing will be published before launch, and any payment-partner fees, taxes, or withdrawal charges are shown clearly before you confirm.",
  },
];

export function FAQ({ onContact }) {
  const [openIndex, setOpenIndex] = useState(0);

  const toggle = (idx) => {
    setOpenIndex((prev) => (prev === idx ? -1 : idx));
  };

  return (
    <section className="ms-faq-section" id="faq">
      <div className="ms-section-inner ms-faq-layout">
        <div className="ms-faq-left">
          <h2 className="ms-h2">Questions worth asking first</h2>
          <p className="ms-lead-muted">
            The things people usually want to know before they put a working
            relationship somewhere new.
          </p>
          <button type="button" className="ms-faq-ask" onClick={onContact}>
            Ask us something else <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="ms-faq-list">
          {faqItems.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className={`ms-faq-item ${isOpen ? "is-open" : ""}`}
              >
                <button
                  type="button"
                  className="ms-faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => toggle(idx)}
                >
                  <span className="ms-faq-q">{item.q}</span>
                  <span className="ms-faq-icon" aria-hidden="true">
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && <p className="ms-faq-a">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
