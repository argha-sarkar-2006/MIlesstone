import React from "react";
import "./Hero.css";

const stages = [
  {
    label: "Before work",
    text: "Clear agreements before work begins.",
  },
  {
    label: "During work",
    text: "Evidence-backed work submissions.",
  },
  {
    label: "If it goes wrong",
    text: "Fair dispute review for both parties.",
  },
];

export function Hero({ onGetStarted }) {
  const handleSeeHowItWorks = () => {
    const el = document.querySelector("#how-it-works");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div id="top">
      <section className="ms-hero-section">
        <div className="ms-hero-frame">
          {/* Subtle atmospheric backdrop matching the PDF's calm editorial workspace aesthetic */}
          <div className="ms-hero-backdrop" aria-hidden="true">
            <div className="ms-hero-orb ms-hero-orb--left" />
            <div className="ms-hero-orb ms-hero-orb--right" />
            <div className="ms-hero-grid-overlay" />
          </div>

          <div className="ms-hero-content">
            <div className="ms-hero-top-row">
              <p className="ms-hero-lead">
                Bring your client. Bring your freelancer. Manage agreements, track
                milestones, verify deliverables and handle disagreements through
                one transparent platform.
              </p>
            </div>

            <div className="ms-hero-bottom-row">
              <h1 className="ms-hero-title">
                Good work deserves fair payment.
                <br />
                Every agreement deserves protection.
              </h1>

              <div className="ms-hero-actions">
                <button
                  type="button"
                  className="ms-hero-btn-primary"
                  onClick={onGetStarted}
                >
                  Get Started
                </button>
                <button
                  type="button"
                  className="ms-hero-btn-secondary"
                  onClick={handleSeeHowItWorks}
                >
                  See How It Works
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Before work / During work / If it goes wrong */}
      <section className="ms-stages-strip" aria-label="Project lifecycle stages">
        <div className="ms-container">
          <div className="ms-stages-list">
            {stages.map((stage) => (
              <div key={stage.label} className="ms-stage-row">
                <span className="ms-stage-label">{stage.label}</span>
                <span className="ms-stage-text">{stage.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
