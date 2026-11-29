import React from "react";
import "./Solution.css";

const stages = [
  {
    num: "01",
    title: "Agreements",
    desc: "Define scope, deliverables, deadlines and responsibilities.",
    tag: "sets the criteria",
  },
  {
    num: "02",
    title: "Milestones",
    desc: "Break projects into manageable stages with clear completion conditions.",
    tag: "stages the work",
  },
  {
    num: "03",
    title: "Work verification",
    desc: "Collect deliverables and supporting evidence against agreed requirements.",
    tag: "proves delivery",
  },
  {
    num: "04",
    title: "Payment coordination",
    desc: "Connect milestone payments to an appropriate regulated payment partner.",
    tag: "tracks settlement",
  },
  {
    num: "05",
    title: "Fair dispute resolution",
    desc: "Give both parties an evidence-based process for resolving disagreements.",
    tag: "reviews the record",
  },
];

export function Solution() {
  return (
    <section className="ms-solution-section" id="solution">
      <div className="ms-section-inner">
        <div className="ms-solution-header">
          <h2 className="ms-h2">
            One workspace. Both sides. The same record.
          </h2>
          <p className="ms-lead-muted">
            Not a marketplace and not a bank. A shared place where what you
            agreed, what was delivered and what happened next are linked — so each
            step can be checked against the one before it.
          </p>
        </div>

        <div className="ms-solution-grid">
          {stages.map((item) => (
            <article key={item.num} className="ms-solution-card">
              <div className="ms-solution-card__top">
                <span className="ms-solution-card__num">{item.num}</span>
                <h3 className="ms-solution-card__title">{item.title}</h3>
                <p className="ms-solution-card__desc">{item.desc}</p>
              </div>
              <div className="ms-solution-card__tag">
                <span aria-hidden="true">→</span> {item.tag}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
