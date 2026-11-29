import React from "react";

const ShieldIcon = () => (
  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
);

const tiers = [
  {
    color: "blue",
    label: "TIER 1 · NEGOTIATION",
    window: "72h Window",
    title: "Direct Split Offers",
    desc: "Client and freelancer exchange immutable settlement proposals and counteroffers inside a fixed 72-hour window.",
    bullets: [
      "Proposed split ≤ frozen milestone balance",
      "Only the counterparty can accept an offer",
      "Timer expiry escalates—never auto-awards funds",
    ],
  },
  {
    color: "amber",
    label: "TIER 2 · AI EVIDENCE REVIEW",
    window: "<120s Target",
    title: "Advisory Evidence Check",
    desc: "Claude AI compares structured acceptance criteria against the frozen SHA-256 evidence snapshot in under 120 seconds.",
    bullets: [
      "Outputs strict JSON findings & confidence score",
      "Anchors reportHash on-chain; moves zero funds",
      "Auto-release disabled by default in production",
    ],
  },
  {
    color: "green",
    label: "TIER 3 · ARBITRATION",
    window: "Dual EIP-712 Keys",
    title: "Arbiter + Separate Signer",
    desc: "One independent arbiter reviews the frozen snapshot and signs a ruling; a separate Settlement Signer verifies and authorizes payout.",
    bullets: [
      "ARBITER_ROLE and SETTLEMENT_SIGNER_ROLE must differ",
      "Freelancer + Client award = frozen balance",
      "EIP-712 domain separation, nonces & deadlines",
    ],
  },
];

export function DisputeTiersSection() {
  return (
    <section className="lp-section lp-section-dark" id="disputes">
      <div className="lp-section-label lp-section-label-dark">THREE-TIER DISPUTE RESOLUTION</div>
      <h2 className="lp-section-heading lp-section-heading-dark" style={{ maxWidth: 700 }}>
        Structured escalation before human arbitration—and dual-key payout.
      </h2>
      <p className="lp-section-desc lp-section-desc-dark">
        On a client's second rejection, disputed milestone funds freeze immediately. Ordinary release is blocked until one of three deterministic tiers resolves the split.
      </p>

      <div className="lp-dispute-cards">
        {tiers.map((tier) => (
          <div key={tier.label} className="lp-dispute-card">
            <div className={`lp-dispute-card-bar ${tier.color}`} />
            <div className="lp-dispute-card-body">
              <div className="lp-dispute-card-meta">
                <span className={`lp-dispute-tier-label ${tier.color}`}>{tier.label}</span>
                <span className="lp-dispute-window">{tier.window}</span>
              </div>
              <div className="lp-dispute-title">{tier.title}</div>
              <p className="lp-dispute-desc">{tier.desc}</p>
              <ul className={`lp-dispute-bullets ${tier.color}`}>
                {tier.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>

      {/* Governing Principle */}
      <div className="lp-governing">
        <div className="lp-governing-icon">
          <ShieldIcon />
        </div>
        <div>
          <div className="lp-governing-label">
            <span className="lp-governing-dot" />
            GOVERNING PRINCIPLE
          </div>
          <div className="lp-governing-text">
            No AI model, ordinary organization administrator, or single platform-owner key may unilaterally change a contested award and move funds.
          </div>
        </div>
      </div>
    </section>
  );
}
