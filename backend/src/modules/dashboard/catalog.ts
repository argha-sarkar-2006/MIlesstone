export type DashboardRole = "admin" | "client" | "freelancer";

export type DashboardPageMeta = {
  role: DashboardRole;
  page: string;
  title: string;
  description: string;
  frontendPath: string;
  apiPath: string;
  actionEndpoints: string[];
};

const ADMIN_PAGE_SPECS: Omit<DashboardPageMeta, "role" | "frontendPath" | "apiPath">[] = [
  { page: "overview", title: "Operations Overview", description: "Portfolio KPIs, active escrows, deadlines, and recent transactions.", actionEndpoints: ["GET /api/v1/dashboard/admin/overview", "POST /api/v1/escrows"] },
  { page: "projects", title: "Projects", description: "Manage created projects, escrows, deadlines, and funding state.", actionEndpoints: ["GET /api/v1/escrows", "POST /api/v1/escrows"] },
  { page: "clients", title: "Clients", description: "Review client participants and pending client invitations.", actionEndpoints: ["POST /api/v1/escrows/{id}/invitations"] },
  { page: "freelancers", title: "Freelancers", description: "Review freelancer participants, assignments, and pending invitations.", actionEndpoints: ["POST /api/v1/escrows/{id}/invitations"] },
  { page: "agreements", title: "Agreements", description: "Track escrow drafts, terms acceptance, and milestone allocations.", actionEndpoints: ["POST /api/v1/escrows", "PATCH /api/v1/escrows/{id}", "POST /api/v1/escrows/{id}/terms/accept"] },
  { page: "milestones", title: "Milestones", description: "Inspect milestone delivery, revision, and deadline states.", actionEndpoints: ["GET /api/v1/milestones/{id}", "PATCH /api/v1/milestones/{id}"] },
  { page: "escrow", title: "Escrow", description: "Monitor locked balances, on-chain contract state, and milestone allocations.", actionEndpoints: ["GET /api/v1/escrows/{id}/chain", "POST /api/v1/escrows/{id}/fund/prepare"] },
  { page: "payments", title: "Payments", description: "Review funding, releases, refunds, and pull-withdrawal records.", actionEndpoints: ["GET /api/v1/escrows/{id}/payments", "POST /api/v1/withdrawals/prepare"] },
  { page: "disputes", title: "Disputes", description: "Monitor evidence windows, AI review records, and arbitration cases.", actionEndpoints: ["GET /api/v1/disputes", "GET /api/v1/disputes/{id}"] },
  { page: "documents", title: "Documents", description: "Browse agreements, evidence uploads, and verified snapshot commitments.", actionEndpoints: ["GET /api/v1/evidence/{versionId}", "GET /api/v1/evidence/{versionId}/download-url"] },
  { page: "reports", title: "Reports", description: "Inspect deployment health, reconciliation events, and audit logs.", actionEndpoints: ["GET /api/v1/escrows/{id}/events", "GET /api/v1/admin/health"] },
  { page: "notifications", title: "Notifications", description: "Read operational alerts, invitations, and deadline reminders.", actionEndpoints: ["GET /api/v1/notifications", "POST /api/v1/notifications/{id}/read"] },
  { page: "team", title: "Team & Access", description: "Manage linked wallets, API keys, and active arbiter/signer role status.", actionEndpoints: ["GET /api/v1/wallets", "GET /api/v1/api-keys", "POST /api/v1/api-keys"] },
  { page: "settings", title: "Settings", description: "Configure wallets, webhook endpoints, and account security.", actionEndpoints: ["POST /api/v1/wallets/siwe/nonce", "GET /api/v1/webhook-endpoints", "POST /api/v1/webhook-endpoints"] },
];

const CLIENT_PAGE_SPECS: Omit<DashboardPageMeta, "role" | "frontendPath" | "apiPath">[] = [
  { page: "overview", title: "Client Overview", description: "Summary of funded escrows, submissions awaiting review, and upcoming deadlines.", actionEndpoints: ["GET /api/v1/dashboard/client/overview"] },
  { page: "projects", title: "My Projects", description: "Review assigned client escrows, milestone progress, and funding status.", actionEndpoints: ["GET /api/v1/escrows", "POST /api/v1/escrows"] },
  { page: "agreements", title: "Agreements", description: "Review scope, milestone terms, acceptance criteria, and terms hash.", actionEndpoints: ["POST /api/v1/escrows/{id}/terms/accept", "POST /api/v1/escrows/{id}/cancel/prepare"] },
  { page: "milestones", title: "Milestones", description: "Track milestone progress, deadlines, deliverables, and payment states.", actionEndpoints: ["GET /api/v1/milestones/{id}"] },
  { page: "reviews", title: "Deliverable Reviews", description: "Compare submitted work against acceptance criteria to approve, request revision, or dispute.", actionEndpoints: ["POST /api/v1/milestones/{id}/approve/prepare", "POST /api/v1/milestones/{id}/request-revision/prepare", "POST /api/v1/milestones/{id}/dispute/prepare", "POST /api/v1/milestones/{id}/objection"] },
  { page: "funding", title: "Escrow & Funding", description: "Fund accepted agreements and claim refunds when work deadlines expire.", actionEndpoints: ["POST /api/v1/escrows/{id}/fund/prepare", "POST /api/v1/escrows/{id}/claim-refund/prepare"] },
  { page: "transactions", title: "Payments & Transactions", description: "Review funding confirmations, releases, refunds, and pull withdrawals.", actionEndpoints: ["GET /api/v1/escrows/{id}/payments", "GET /api/v1/payouts/me", "POST /api/v1/withdrawals/prepare"] },
  { page: "disputes", title: "Disputes", description: "Raise or follow disputes, propose/accept settlement offers, and inspect AI review summaries.", actionEndpoints: ["GET /api/v1/disputes", "POST /api/v1/disputes/{id}/offers/prepare", "POST /api/v1/disputes/{id}/offers/{offerId}/accept/prepare"] },
  { page: "documents", title: "Documents", description: "Access private evidence versions and agreement records scoped to participants.", actionEndpoints: ["POST /api/v1/evidence/uploads", "GET /api/v1/evidence/{versionId}/download-url"] },
  { page: "activity", title: "Messages & Activity", description: "Follow recorded agreement, submission, review, and chain timeline events.", actionEndpoints: ["GET /api/v1/escrows/{id}/events"] },
  { page: "notifications", title: "Notifications", description: "Get updates on deliverable submissions, deadlines, funding, and disputes.", actionEndpoints: ["GET /api/v1/notifications", "POST /api/v1/notifications/{id}/read"] },
  { page: "settings", title: "Settings", description: "Manage linked SIWE wallets, API keys, and webhook endpoints.", actionEndpoints: ["GET /api/v1/wallets", "POST /api/v1/wallets/siwe/verify", "GET /api/v1/webhook-endpoints"] },
];

const FREELANCER_PAGE_SPECS: Omit<DashboardPageMeta, "role" | "frontendPath" | "apiPath">[] = [
  { page: "overview", title: "Freelancer Overview", description: "Active work, pending agreements, upcoming deadlines, and payout credits.", actionEndpoints: ["GET /api/v1/dashboard/freelancer/overview"] },
  { page: "projects", title: "My Projects", description: "Track client escrows, agreement status, and milestone progress.", actionEndpoints: ["GET /api/v1/escrows", "POST /api/v1/escrows/{id}/accept/prepare"] },
  { page: "milestones", title: "Milestones", description: "Review milestone requirements, acceptance criteria, amounts, and deadlines.", actionEndpoints: ["GET /api/v1/milestones/{id}"] },
  { page: "tasks", title: "My Tasks", description: "Prioritize open deliverables and active revision requests by deadline.", actionEndpoints: ["GET /api/v1/milestones/{id}/submissions"] },
  { page: "submissions", title: "Deliverable Submissions", description: "Upload private evidence and submit on-chain proof for client review.", actionEndpoints: ["POST /api/v1/evidence/uploads", "POST /api/v1/evidence/{versionId}/confirm", "POST /api/v1/milestones/{id}/submissions", "POST /api/v1/milestones/{id}/submit/prepare"] },
  { page: "revisions", title: "Feedback & Revisions", description: "Inspect revision requests and submit updated evidence against criteria.", actionEndpoints: ["POST /api/v1/milestones/{id}/submissions", "POST /api/v1/milestones/{id}/dispute-requests"] },
  { page: "earnings", title: "Earnings & Payouts", description: "Track credited payouts and prepare on-chain pull withdrawals.", actionEndpoints: ["GET /api/v1/payouts/me", "POST /api/v1/withdrawals/prepare"] },
  { page: "agreements", title: "Agreements", description: "Review invitations, escrow terms, and accept terms prior to on-chain join.", actionEndpoints: ["GET /api/v1/invitations/{token}", "POST /api/v1/invitations/{token}/accept", "POST /api/v1/escrows/{id}/terms/accept"] },
  { page: "disputes", title: "Disputes", description: "Upload counter-evidence, negotiate settlement offers, and track AI/arbiter progress.", actionEndpoints: ["GET /api/v1/disputes", "POST /api/v1/disputes/{id}/offers/prepare", "GET /api/v1/disputes/{id}/ai-review/summary"] },
  { page: "documents", title: "Documents", description: "Access uploaded deliverables and participant-shared evidence.", actionEndpoints: ["GET /api/v1/evidence/{versionId}", "GET /api/v1/evidence/{versionId}/download-url"] },
  { page: "activity", title: "Messages & Activity", description: "Follow recorded escrow events, submissions, and review transitions.", actionEndpoints: ["GET /api/v1/escrows/{id}/events"] },
  { page: "notifications", title: "Notifications", description: "Receive revision, release, deadline, and dispute alerts.", actionEndpoints: ["GET /api/v1/notifications", "POST /api/v1/notifications/{id}/read"] },
  { page: "settings", title: "Settings", description: "Manage SIWE-linked wallets, API keys, and webhook subscriptions.", actionEndpoints: ["GET /api/v1/wallets", "POST /api/v1/wallets/siwe/nonce", "GET /api/v1/api-keys"] },
];

function buildRolePages(
  role: DashboardRole,
  specs: Omit<DashboardPageMeta, "role" | "frontendPath" | "apiPath">[]
): DashboardPageMeta[] {
  return specs.map((s) => ({
    ...s,
    role,
    frontendPath: `/${role}/${s.page}`,
    apiPath:
      s.page === "overview"
        ? `/api/v1/dashboard/${role}/overview`
        : `/api/v1/dashboard/${role}/pages/${s.page}`,
  }));
}

export const DASHBOARD_CATALOG: Record<DashboardRole, DashboardPageMeta[]> = {
  admin: buildRolePages("admin", ADMIN_PAGE_SPECS),
  client: buildRolePages("client", CLIENT_PAGE_SPECS),
  freelancer: buildRolePages("freelancer", FREELANCER_PAGE_SPECS),
};
