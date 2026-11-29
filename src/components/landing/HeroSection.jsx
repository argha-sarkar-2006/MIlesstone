import React from "react";

const CONTRACT_ADDR = "0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59";

const milestones = [
  {
    name: "M1 · API Auth & Checkout Schema",
    sub: "Released · tx 0x91f...3u2",
    amount: "$24,000",
    status: "settled",
    statusLabel: "+ SETTLED",
  },
  {
    name: "M2 · Payment Adapter & Webhooks",
    sub: "SHA-256 anchored · 72h review",
    amount: "$32,000",
    status: "submitted",
    statusLabel: "+ SUBMITTED",
  },
  {
    name: "M3 · QA & Production Handoff",
    sub: "Unstarted · Due Dec 2",
    amount: "$28,000",
    status: "pending",
    statusLabel: "+ PENDING",
  },
];

const stats = [
  { value: "1,000+", unit: "escrows/mo", label: "Initial MVP throughput target (100k/mo ready)" },
  { value: "72h", unit: "SLA window", label: "Structured review & Tier 1 negotiation timers" },
  { value: "<120s", unit: "AI triage", label: "Advisory Claude evidence check with hash proof" },
  { value: "2 distinct", unit: "keys", label: "Separate Arbiter & Settlement Signer authorization" },
];

export function HeroSection({ onLaunchDemo }) {
  return (
    <section className="lp-hero" id="hero">
      <div className="lp-hero-main">
        {/* Left */}
        <div className="lp-hero-left">
          <div className="lp-hero-breadcrumb">
            <span>DEV&lt;/&gt;NEXUS</span>
            <span style={{ color: "#1e293b" }}>·</span>
            <span>Blockchain &amp; Cybersecurity Track</span>
          </div>

          <h1 className="lp-hero-heading">
            Milestone escrow that starts from one link.
          </h1>

          <p className="lp-hero-desc">
            Convert informal WhatsApp and LinkedIn freelance deals into funded milestones, explicit acceptance criteria, SHA-256 hashed private evidence, and three-tier dispute resolution—where no single person or AI can both decide an award and move funds.
          </p>

          <div className="lp-hero-actions">
            <button className="lp-btn-hero-primary" onClick={onLaunchDemo}>
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 16 16">
                <rect x="2" y="2" width="12" height="12" rx="2" />
                <path d="M6 8h4M8 6v4" />
              </svg>
              Create Escrow Agreement
            </button>
            <a
              href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDR}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn-hero-secondary"
            >
              Explore Sepolia Contract
              <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 16 16">
                <path d="M7 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9" />
                <path d="M13 3h-4m4 0v4m0-4L7 9" />
              </svg>
            </a>
          </div>

          <div className="lp-hero-trust">
            {["Funded upfront", "Private SHA-256 evidence", "Pull-only withdraw()"].map((t) => (
              <span key={t} className="lp-trust-item">
                <span className="lp-trust-check">✓</span> {t}
              </span>
            ))}
          </div>
        </div>

        {/* Right — Mock Agreement Card */}
        <div>
          <div className="lp-hero-card">
            {/* Card header */}
            <div className="lp-mock-header">
              <div className="lp-mock-header-left">
                <div className="lp-mock-id-label">AGREEMENT #ML-2048 · NORTHSTAR STUDIO</div>
                <div className="lp-mock-title">Helio Checkout Rebuild</div>
              </div>
              <span className="lp-mock-funded-badge">
                <span className="lp-mock-funded-dot" />
                FUNDED · $84,000
              </span>
            </div>

            {/* Progress bar */}
            <div className="lp-mock-progress-wrap">
              <div className="lp-mock-progress-bar">
                <div className="lp-mock-progress-fill" />
              </div>
            </div>

            {/* Milestones */}
            {milestones.map((m) => (
              <div key={m.name} className="lp-mock-milestone">
                <div className="lp-mock-ms-info">
                  <div className="lp-mock-ms-name">{m.name}</div>
                  <div className="lp-mock-ms-sub">{m.sub}</div>
                </div>
                <div className="lp-mock-ms-right">
                  <span className="lp-mock-amount">{m.amount}</span>
                  <span className={`lp-mock-status ${m.status}`}>{m.statusLabel}</span>
                </div>
              </div>
            ))}

            {/* Footer */}
            <div className="lp-mock-footer">
              <span className="lp-mock-footer-addr">Sepolia: 0xb68…A059</span>
              <div className="lp-mock-footer-tags">
                <span className="lp-mock-tag green">Released ($24k)</span>
                <span style={{ color: "#1e293b" }}>·</span>
                <span className="lp-mock-tag amber">Remaining ($60k) · $8k</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="lp-hero-stats">
        {stats.map((s) => (
          <div key={s.unit} className="lp-hero-stat">
            <div className="lp-stat-value">
              {s.value} <span style={{ fontSize: "14px", fontWeight: 600, color: "#94a3b8" }}>{s.unit}</span>
            </div>
            <div className="lp-stat-label">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
