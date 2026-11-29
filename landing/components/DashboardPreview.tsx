"use client";

import React, { useState } from "react";
import Link from "next/link";

type Tone = "green" | "amber" | "muted";

interface PreviewRow {
  label: string;
  detail: string;
  value: string;
  tone: Tone;
}

interface PreviewTab {
  id: string;
  label: string;
  subtitle: string;
  parties: string;
  badge: string;
  badgeTone: Tone;
  rows: PreviewRow[];
}

const previewTabs: PreviewTab[] = [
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

const badgeStyles: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  muted: "bg-gray-100 text-gray-600",
};

const valStyles: Record<Tone, string> = {
  green: "text-emerald-700",
  amber: "text-amber-700",
  muted: "text-gray-500",
};

export default function DashboardPreview() {
  const [activeTabId, setActiveTabId] = useState("overview");
  const activeTab =
    previewTabs.find((tab) => tab.id === activeTabId) || previewTabs[0];

  return (
    <section
      id="platform-preview"
      className="bg-[#141518] px-4 py-16 text-slate-50 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h2 className="mb-3.5 max-w-[560px] text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-white sm:text-[38px]">
              Everything important about a project. In one place.
            </h2>
            <p className="max-w-[560px] text-[15px] leading-relaxed text-zinc-400">
              Every view below reads from the same project record. Change the
              agreement, and the milestones, evidence and review all follow it.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13.5px] font-medium text-zinc-200 hover:text-white hover:underline"
          >
            Explore the Platform <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[230px_1fr]">
          <div
            className="flex flex-row flex-wrap gap-1.5 lg:flex-col lg:gap-1"
            role="tablist"
            aria-label="Project views"
          >
            {previewTabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTabId(tab.id)}
                  className={`rounded-lg border px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
                    isActive
                      ? "border-[#2e3138] bg-[#202227] text-white"
                      : "border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            className="overflow-hidden rounded-2xl border border-zinc-800 bg-white text-gray-900 shadow-2xl"
            role="tabpanel"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-5 py-5 sm:px-7">
              <div>
                <div className="mb-1 font-mono text-[11.5px] text-gray-500">
                  {activeTab.subtitle}
                </div>
                <div className="text-[17px] font-semibold text-gray-900">
                  {activeTab.parties}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ${badgeStyles[activeTab.badgeTone]}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {activeTab.badge}
              </span>
            </div>

            <div className="divide-y divide-slate-100 px-5 sm:px-7">
              {activeTab.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col items-start justify-between gap-1.5 py-4.5 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div>
                    <div className="mb-0.5 text-[14px] font-semibold text-gray-900">
                      {row.label}
                    </div>
                    <div className="text-[13px] text-gray-500">
                      {row.detail}
                    </div>
                  </div>
                  <span
                    className={`whitespace-nowrap text-[12.5px] font-medium ${valStyles[row.tone]}`}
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
