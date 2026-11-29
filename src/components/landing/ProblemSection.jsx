import React from "react";

const risks = [
  {
    color: "red",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    ),
    riskLabel: "RISK 01 · CLIENT EXPOSURE",
    title: "Client pays upfront, freelancer ghosts",
    desc: "Advance payments carry zero delivery enforcement. When deadlines slip or a contractor stops replying, agencies have no automatic refund path.",
    guard: "Guard: claimRefund() on deadline + grace",
  },
  {
    color: "purple",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
      </svg>
    ),
    riskLabel: "RISK 02 · FREELANCER EXPOSURE",
    title: "Freelancer delivers, client vanishes",
    desc: "Completed builds sit unreviewed for weeks with no objective approval timer, no timestamped submission proof, and no automated payout path.",
    guard: "Guard: 72h review timer + AI check",
  },
  {
    color: "blue",
    icon: (
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
      </svg>
    ),
    riskLabel: "RISK 03 · DISPUTE DEADLOCK",
    title: "Vague criteria & scattered evidence",
    desc: "Chat screenshots and mutable links collapse when disagreements start. Without frozen SHA-256 snapshots, disputes turn into subjective stalemates.",
    guard: "Guard: SHA-256 snapshot + Merkle root",
  },
];

export function ProblemSection() {
  return (
    <section className="lp-section lp-section-light" id="how-it-works">
      <div className="lp-section-label">THE PROBLEM</div>
      <h2 className="lp-section-heading">
        In chat-based freelance deals, whoever goes silent wins.
      </h2>
      <p className="lp-section-desc">
        Software agencies and freelancers still close contracts in WhatsApp and LinkedIn—leaving both parties exposed without locked funds, structured acceptance criteria, or verifiable evidence.
      </p>

      <div className="lp-problem-cards">
        {risks.map((risk) => (
          <div key={risk.riskLabel} className="lp-problem-card">
            <div className={`lp-problem-icon ${risk.color}`}>{risk.icon}</div>
            <div className="lp-problem-risk-label">{risk.riskLabel}</div>
            <div className="lp-problem-title">{risk.title}</div>
            <p className="lp-problem-desc">{risk.desc}</p>
            <code className="lp-problem-guard">{risk.guard}</code>
          </div>
        ))}
      </div>
    </section>
  );
}
