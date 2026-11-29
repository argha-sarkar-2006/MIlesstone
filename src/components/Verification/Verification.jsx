import React from "react";
import "./Verification.css";

const professions = [
  "Software developers",
  "UI/UX designers",
  "Graphic designers",
  "Video editors",
  "Content writers",
  "SEO & marketers",
  "3D & CAD artists",
  "AI/ML developers",
];

const layers = [
  {
    code: "L1",
    name: "Authenticity",
    question: "Is there evidence that the claimed work was submitted?",
    detail: "Files, commits, exports and links, each timestamped on upload.",
  },
  {
    code: "L2",
    name: "Completeness",
    question: "Are the agreed deliverables included?",
    detail: "Each deliverable in the agreement is matched to something submitted.",
  },
  {
    code: "L3",
    name: "Requirements",
    question: "Do the deliverables satisfy measurable acceptance criteria?",
    detail: "Word count, resolution, page load, file format — whatever was agreed.",
  },
];

export function Verification({ onExplore }) {
  return (
    <section className="ms-verif-section" id="verification">
      <div className="ms-section-inner ms-verif-layout">
        <div className="ms-verif-left">
          <h2 className="ms-h2">
            Different professions.
            <br />
            One consistent verification process.
          </h2>
          <p className="ms-lead-muted">
            It isn&apos;t only for software. Any work that can be described in
            an agreement can be checked against it.
          </p>

          <div className="ms-verif-pills">
            {professions.map((role) => (
              <span key={role} className="ms-verif-pill">
                {role}
              </span>
            ))}
          </div>

          <button
            type="button"
            className="ms-verif-link"
            onClick={onExplore}
          >
            Explore Work Verification <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="ms-verif-right">
          <div className="ms-verif-box">
            <div className="ms-verif-box__head">
              Every submission passes through three layers, in order
            </div>

            <div className="ms-verif-layers">
              {layers.map((layer) => (
                <div key={layer.code} className="ms-verif-layer">
                  <div className="ms-verif-layer__code">{layer.code}</div>
                  <div className="ms-verif-layer__name">{layer.name}</div>
                  <div className="ms-verif-layer__content">
                    <p className="ms-verif-layer__q">{layer.question}</p>
                    <p className="ms-verif-layer__d">{layer.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="ms-verif-box__foot">
              <span className="ms-verif-info-dot" aria-hidden="true">
                i
              </span>
              <span>
                Automated checks help verify requirements. They do not guarantee
                subjective quality or replace human judgment.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
