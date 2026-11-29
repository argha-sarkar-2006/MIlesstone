import React from "react";
import "./CTA.css";

export function CTA({ onCreateWorkspace }) {
  const handleExploreHowItWorks = () => {
    const el = document.querySelector("#how-it-works");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="ms-cta-section" id="get-started">
      <div className="ms-cta-inner">
        <h2 className="ms-cta-title">
          Start your next project with clarity.
        </h2>
        <p className="ms-cta-desc">
          Whether you&apos;re hiring someone or delivering the work, build a
          transparent working relationship from day one.
        </p>

        <div className="ms-cta-actions">
          <button
            type="button"
            className="ms-cta-btn-primary"
            onClick={onCreateWorkspace}
          >
            Create Your Workspace
          </button>
          <button
            type="button"
            className="ms-cta-btn-secondary"
            onClick={handleExploreHowItWorks}
          >
            Explore How It Works
          </button>
        </div>
      </div>
    </section>
  );
}
