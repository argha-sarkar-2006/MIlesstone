import React from "react";
import "./Problem.css";

const problemColumns = [
  {
    title: "If you deliver the work",
    items: [
      "Completed work, but payment is delayed.",
      "Client changes requirements after work starts.",
      "No clear proof of what was originally agreed.",
      "Disputes become personal arguments.",
    ],
  },
  {
    title: "If you pay for the work",
    items: [
      "Paid for work that did not meet expectations.",
      "Unclear deliverables and deadlines.",
      "Difficult to track project progress.",
      "No structured way to request revisions.",
    ],
  },
];

export function Problem() {
  return (
    <section className="ms-problem-section" id="problem">
      <div className="ms-section-inner">
        <div className="ms-problem-header">
          <h2 className="ms-h2">Both sides deserve protection.</h2>
          <p className="ms-lead-muted">
            Most working relationships don&apos;t fail because someone set out to
            cheat. They fail when nobody wrote down what was agreed.
          </p>
        </div>

        <div className="ms-problem-grid">
          {problemColumns.map((col) => (
            <div key={col.title} className="ms-problem-card">
              <h3 className="ms-problem-card__title">{col.title}</h3>
              <ul className="ms-problem-card__list">
                {col.items.map((item) => (
                  <li key={item} className="ms-problem-card__item">
                    <span className="ms-problem-card__dash" aria-hidden="true">
                      —
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="ms-problem-callout">
          The problem isn&apos;t always a lack of trust.
          <br />
          <span>Sometimes, it&apos;s a lack of structure.</span>
        </p>
      </div>
    </section>
  );
}
