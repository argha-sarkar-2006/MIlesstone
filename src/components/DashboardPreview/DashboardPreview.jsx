import React, { useState } from "react";
import "./DashboardPreview.css";

const previewTabs = [
  {
    id: "overview",
    label: "Project overview",
    subtitle: "Website Development · Project overview",
    parties: "Harbor & Pine Studio × Lena Ortiz",
    badge: "Active",
    badgeTone: "green",
    rows: [
      {
        label: "Agreement",
        detail: "Scope v3 accepted Mar 4",
        value: "Concept mockup",
        tone: "muted",
      },
      {
        label: "Milestones",
        detail: "1 approved · 1 in progress · 1 upcoming",
        value: "On schedule",
        tone: "green",
      },
      {
        label: "Open requests",
        detail: "1 revision request on Milestone 02",
        value: "1 open",
        tone: "amber",
      },
      {
        label: "Disputes",
        detail: "No disputes raised",
        value: "None",
        tone: "muted",
      },
    ],
  },
  {
    id: "agreement",
    label: "Agreement",
    subtitle: "Website Development · Agreement",
    parties: "Scope v3 · Signed by both parties",
    badge: "Locked",
    badgeTone: "green",
    rows: [
      {
        label: "Deliverables",
        detail: "Marketing site, CMS setup, responsive QA",
        value: "3 milestones",
        tone: "muted",
      },
      {
        label: "Revision limit",
        detail: "Up to 2 revision rounds per milestone",
        value: "Agreed",
        tone: "green",
      },
      {
        label: "Review window",
        detail: "5 business days from submission",
        value: "Active",
        tone: "muted",
      },
      {
        label: "Change log",
        detail: "v3 added mobile navigation spec (Mar 4)",
        value: "Approved",
        tone: "green",
      },
    ],
  },
  {
    id: "timeline",
    label: "Milestone timeline",
    subtitle: "Website Development · Milestone timeline",
    parties: "Total agreed value · $12,400",
    badge: "On track",
    badgeTone: "green",
    rows: [
      {
        label: "Milestone 01 · Wireframes",
        detail: "Approved Feb 18 · Settled via partner",
        value: "Completed",
        tone: "green",
      },
      {
        label: "Milestone 02 · Frontend build",
        detail: "Due Mar 18 · Revision round 1 active",
        value: "In progress",
        tone: "amber",
      },
      {
        label: "Milestone 03 · Launch & handoff",
        detail: "Scheduled Apr 2 · Not yet funded",
        value: "Upcoming",
        tone: "muted",
      },
    ],
  },
  {
    id: "submission",
    label: "Deliverable submission",
    subtitle: "Website Development · Deliverable submission",
    parties: "Milestone 02 · Submission #2",
    badge: "Timestamped",
    badgeTone: "green",
    rows: [
      {
        label: "Staging deployment",
        detail: "https://staging.harborpine.example · Mar 12",
        value: "Attached",
        tone: "green",
      },
      {
        label: "Source repository",
        detail: "Commit 9a4f21c · SHA-256 recorded",
        value: "Verified",
        tone: "green",
      },
      {
        label: "QA checklist",
        detail: "Desktop + mobile breakpoints captured",
        value: "Included",
        tone: "muted",
      },
    ],
  },
  {
    id: "verification",
    label: "Verification report",
    subtitle: "Website Development · Verification report",
    parties: "Three-layer check · Milestone 02",
    badge: "Passed L1–L2",
    badgeTone: "amber",
    rows: [
      {
        label: "L1 · Authenticity",
        detail: "Upload hashes and timestamps recorded",
        value: "Verified",
        tone: "green",
      },
      {
        label: "L2 · Completeness",
        detail: "All 4 agreed deliverables matched",
        value: "Verified",
        tone: "green",
      },
      {
        label: "L3 · Requirements",
        detail: "1 responsive breakpoint pending re-check",
        value: "1 item open",
        tone: "amber",
      },
    ],
  },
  {
    id: "payment",
    label: "Payment activity",
    subtitle: "Website Development · Payment activity",
    parties: "Processed via regulated payment partner",
    badge: "Synced",
    badgeTone: "green",
    rows: [
      {
        label: "M1 · Settlement",
        detail: "Ref TXN-88412 · Released Feb 19",
        value: "$4,200",
        tone: "green",
      },
      {
        label: "M2 · Partner status",
        detail: "Ref TXN-90214 · Held under partner terms",
        value: "$5,000",
        tone: "amber",
      },
      {
        label: "M3 · Scheduled",
        detail: "Awaiting Milestone 02 completion",
        value: "$3,200",
        tone: "muted",
      },
    ],
  },
  {
    id: "dispute",
    label: "Dispute case",
    subtitle: "Website Development · Dispute case",
    parties: "No active disputes on this project",
    badge: "Clear",
    badgeTone: "muted",
    rows: [
      {
        label: "Case status",
        detail: "Both parties can open a review if needed",
        value: "None",
        tone: "muted",
      },
      {
        label: "Evidence readiness",
        detail: "All agreements and uploads preserved",
        value: "Ready",
        tone: "green",
      },
    ],
  },
];

export function DashboardPreview({ onExplore }) {
  const [activeTabId, setActiveTabId] = useState("overview");
  const activeTab =
    previewTabs.find((tab) => tab.id === activeTabId) || previewTabs[0];

  return (
    <section className="ms-preview-section" id="platform-preview">
      <div className="ms-section-inner">
        <div className="ms-preview-header">
          <div>
            <h2 className="ms-preview-h2">
              Everything important about a project. In one place.
            </h2>
            <p className="ms-preview-sub">
              Every view below reads from the same project record. Change the
              agreement, and the milestones, evidence and review all follow it.
            </p>
          </div>
          <button
            type="button"
            className="ms-preview-explore"
            onClick={onExplore}
          >
            Explore the Platform <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="ms-preview-shell">
          <div className="ms-preview-sidebar" role="tablist" aria-label="Project views">
            {previewTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === activeTab.id}
                className={`ms-preview-tab ${
                  tab.id === activeTab.id ? "is-active" : ""
                }`}
                onClick={() => setActiveTabId(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ms-preview-panel" role="tabpanel">
            <div className="ms-preview-panel__head">
              <div>
                <div className="ms-preview-panel__eyebrow">
                  {activeTab.subtitle}
                </div>
                <div className="ms-preview-panel__title">
                  {activeTab.parties}
                </div>
              </div>
              <span
                className={`ms-preview-badge ms-preview-badge--${activeTab.badgeTone}`}
              >
                <span className="ms-preview-badge__dot" />
                {activeTab.badge}
              </span>
            </div>

            <div className="ms-preview-rows">
              {activeTab.rows.map((row) => (
                <div key={row.label} className="ms-preview-row">
                  <div>
                    <div className="ms-preview-row__label">{row.label}</div>
                    <div className="ms-preview-row__detail">{row.detail}</div>
                  </div>
                  <span
                    className={`ms-preview-row__val ms-preview-row__val--${row.tone}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
