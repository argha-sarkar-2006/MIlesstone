import React from "react";

const stepsRow1 = [
  {
    num: "01 · AGREE",
    title: "Define structured criteria",
    desc: "Agency admin creates milestones, amounts, UTC deadlines, and testable acceptance criteria.",
  },
  {
    num: "02 · INVITE",
    title: "Share one chat link",
    desc: "Send an expiring invite link via WhatsApp or LinkedIn. Freelancer connects a wallet and accepts.",
  },
  {
    num: "03 · FUND",
    title: "Lock funds upfront",
    desc: "Client locks the full milestone allocation in MilestoneEscrow before a single hour of work begins.",
  },
  {
    num: "04 · DELIVER",
    title: "Hash private evidence",
    desc: "Deliverables stay in private S3 storage with ClamAV scanning; only SHA-256 roots go on-chain.",
  },
];

const stepsRow2 = [
  {
    num: "05 · REVIEW",
    title: "Approve, revise, or dispute",
    desc: "Client approves releases, requests one revision with a fresh deadline, or opens a dispute on the 2nd rejection.",
  },
  {
    num: "06 · RESOLVE",
    title: "Three-tier dispute engine",
    desc: "Disputed funds freeze automatically and flow through Negotiation (72h), AI Assessment, and Human Arbitration.",
  },
  {
    num: "07 · SETTLE",
    title: "Verify & pull withdraw",
    desc: "Authorized payouts credit recipient balances once, reconcile with ledger events, and settle via withdraw().",
  },
];

const AlertIcon = ({ color }) => (
  <svg width="16" height="16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const CheckIcon = ({ color }) => (
  <svg width="16" height="16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/>
  </svg>
);

export function WorkflowSection() {
  return (
    <section className="lp-section lp-section-light" style={{ background: "#f8fafc", borderTop: "1px solid #e2e8f0" }}>
      <div className="lp-section-label">END-TO-END WORKFLOW</div>
      <h2 className="lp-section-heading">From one invite link to reconciled settlement.</h2>
      <p className="lp-section-desc">
        Milestones run one at a time with explicit acceptance criteria, reminders at 50% of every window, and pull-only withdrawals.
      </p>

      {/* Row 1 */}
      <div className="lp-workflow-top" style={{ marginBottom: 12 }}>
        {stepsRow1.map((s) => (
          <div key={s.num} className="lp-step-card">
            <div className="lp-step-num">{s.num}</div>
            <div className="lp-step-title">{s.title}</div>
            <div className="lp-step-desc">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Row 2 */}
      <div className="lp-workflow-bottom" style={{ marginBottom: 24 }}>
        {stepsRow2.map((s) => (
          <div key={s.num} className="lp-step-card">
            <div className="lp-step-num">{s.num}</div>
            <div className="lp-step-title">{s.title}</div>
            <div className="lp-step-desc">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Ghost callouts */}
      <div className="lp-ghost-cards">
        <div className="lp-ghost-card amber">
          <div className="lp-ghost-icon">
            <AlertIcon color="#d97706" />
          </div>
          <div>
            <div className="lp-ghost-title">
              If the freelancer ghosts (no proof by deadline + grace period)
            </div>
            <div className="lp-ghost-desc">
              Anyone can invoke claimRefund() on-chain, returning every unreleased milestone directly to the client.
            </div>
          </div>
        </div>

        <div className="lp-ghost-card teal">
          <div className="lp-ghost-icon">
            <CheckIcon color="#0f766e" />
          </div>
          <div>
            <div className="lp-ghost-title">
              If the client ghosts (no review within 72h review window)
            </div>
            <div className="lp-ghost-desc">
              The keeper runs an advisory AI check against objective criteria. If all 9 policy checks pass, autoRelease() pays out; otherwise an arbiter takes over.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
