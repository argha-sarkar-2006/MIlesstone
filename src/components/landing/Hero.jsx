import React from "react";
import "./Hero.css";

const milestones = [
  { name: "M1 · UX Design & Wireframes", sub: "Completed · Verified", amount: "$4,200", status: "settled" },
  { name: "M2 · Frontend Development", sub: "In review · 72h window", amount: "$8,500", status: "active" },
  { name: "M3 · Backend Integration", sub: "Upcoming · Due Dec 15", amount: "$6,800", status: "pending" },
];

const stats = [
  { value: "100%", label: "Agreement clarity before work begins" },
  { value: "3-tier", label: "Dispute resolution process" },
  { value: "Human", label: "Reviewer evaluates every dispute" },
  { value: "Zero", label: "Hidden fees or surprise charges" },
];

export function Hero({ onLaunchDemo }) {
  return (
    <section className="ms-hero" id="hero">
      <div className="ms-hero-inner">
        {/* Left */}
        <div className="ms-hero-left">
          <div className="ms-hero-eyebrow">
            <span className="ms-hero-eyebrow-dot" />
            Transparent freelance agreements
          </div>

          <h1 className="ms-hero-h1">
            Good work deserves<br />
            <span>fair payment.</span><br />
            Every agreement<br />deserves protection.
          </h1>

          <p className="ms-hero-desc">
            Bring your client. Bring your freelancer. Manage agreements, track
            milestones, verify deliverables and handle disagreements through one
            transparent platform.
          </p>

          <div className="ms-hero-actions">
            <button className="ms-btn-hero-primary" onClick={onLaunchDemo}>
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
              Get Started
            </button>
            <button
              className="ms-btn-hero-secondary"
              onClick={() => { const el = document.querySelector("#how-it-works"); if (el) el.scrollIntoView({ behavior: "smooth" }); }}
            >
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" />
              </svg>
              See How It Works
            </button>
          </div>

          <div className="ms-hero-trust">
            {["Clear agreements before work begins", "Evidence-backed submissions", "Human-reviewed dispute resolution"].map((t) => (
              <span key={t} className="ms-hero-trust-item">
                <span className="ms-hero-trust-check">✓</span>
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* Right – Project card */}
        <div>
          <div className="ms-hero-card">
            <div className="ms-hero-card-header">
              <div>
                <div className="ms-hero-card-label">PROJECT #MS-2048 · NORTHSTAR STUDIO</div>
                <div className="ms-hero-card-title">E-Commerce Platform Rebuild</div>
              </div>
              <span className="ms-hero-card-badge">
                <span className="ms-hero-card-badge-dot" />
                ACTIVE · $19,500
              </span>
            </div>

            <div className="ms-hero-progress">
              <div className="ms-hero-progress-fill" />
            </div>

            {milestones.map((m) => (
              <div key={m.name} className="ms-hero-milestone">
                <div>
                  <div className="ms-hero-ms-name">{m.name}</div>
                  <div className="ms-hero-ms-sub">{m.sub}</div>
                </div>
                <div className="ms-hero-ms-right">
                  <span className="ms-hero-ms-amount">{m.amount}</span>
                  <span className={`ms-hero-ms-status ${m.status}`}>{m.status.toUpperCase()}</span>
                </div>
              </div>
            ))}

            <div className="ms-hero-card-footer">
              <span className="ms-hero-card-footer-label">Total project value: $19,500</span>
              <div className="ms-hero-card-tags">
                <span className="ms-hero-tag green">Paid ($4.2k)</span>
                <span className="ms-hero-tag amber">Remaining ($15.3k)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="ms-hero-stats">
        {stats.map((s) => (
          <div key={s.label} className="ms-hero-stat">
            <div className="ms-hero-stat-value">{s.value}</div>
            <div className="ms-hero-stat-label">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
