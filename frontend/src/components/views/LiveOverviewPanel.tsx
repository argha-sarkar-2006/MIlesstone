import React from "react";
import { formatMoneyMinor } from "../../api";
import { useDashboardOverview } from "../../hooks/useDashboardOverview";
import type { DashboardRole } from "../../data/navigationData";
import type { DashboardActionHandler, DashboardNavigation } from "../../types/dashboard";
import { Icon } from "../shared/Icons";

type Props = {
  role: DashboardRole;
  title: string;
  subtitle: string;
  primaryActionLabel: string;
  searchQuery: string;
  onNavigate: DashboardNavigation;
  onActionModal: DashboardActionHandler;
};

export function LiveOverviewPanel({
  role,
  title,
  subtitle,
  primaryActionLabel,
  searchQuery,
  onNavigate,
  onActionModal,
}: Props) {
  const { data, loading, error, reload } = useDashboardOverview(role);
  const q = searchQuery.trim().toLowerCase();

  const escrows = (data?.activeEscrows ?? []).filter(
    (e) => !q || e.title.toLowerCase().includes(q) || e.status.toLowerCase().includes(q)
  );
  const deadlines = data?.upcomingDeadlines ?? [];
  const disputes = data?.openDisputes ?? [];
  const payments = data?.recentPayments ?? [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={() => void reload()} disabled={loading}>
            <Icon name="rotateCcw" size={14} />
            <span>{loading ? "Refreshing…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              onActionModal({
                title: primaryActionLabel,
                description: "Create a structured milestone escrow agreement with deadlines and acceptance criteria.",
                confirmLabel: "Create Escrow Draft",
                liveKind: "create_escrow",
              })
            }
          >
            <Icon name="plus" size={14} />
            <span>{primaryActionLabel}</span>
          </button>
        </div>
      </div>

      {loading && !data && (
        <div className="live-banner">
          <span>Loading workspace overview…</span>
        </div>
      )}

      {error && (
        <div className="live-banner live-banner-error">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="role-page-summary" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            {data.kpis.map((kpi) => (
              <div className="card role-summary-card" key={kpi.label}>
                <span>{kpi.label}</span>
                <strong>{kpi.value}</strong>
                <small>{kpi.note}</small>
              </div>
            ))}
          </div>

          <div className="admin-main-grid">
            <div className="admin-col">
              <section className="card role-records-card">
                <div className="role-records-heading">
                  <div>
                    <h2 className="card-title">Escrows & Agreements</h2>
                    <p>Scoped to your signed-in account</p>
                  </div>
                  <button type="button" className="card-link" onClick={() => onNavigate("agreements")}>
                    View all
                  </button>
                </div>
                <div className="role-record-list">
                  {escrows.length === 0 ? (
                    <div className="role-empty-state">
                      No escrows found yet. Click “{primaryActionLabel}” to create one.
                    </div>
                  ) : (
                    escrows.map((e) => (
                      <article className="role-record-row" key={e.id}>
                        <div className="role-record-icon">
                          <Icon name="fileText" size={16} />
                        </div>
                        <div className="role-record-main">
                          <strong>{e.title}</strong>
                          <span>
                            {e.rail === "PROVIDER_INR" ? "Cashfree INR Sandbox · " : "Sepolia ETH · "}
                            {e.completedMilestones}/{e.milestoneCount} milestones completed · Auto-resolve:{" "}
                            {e.autoResolveEnabled ? "Enabled" : "Off"}
                          </span>
                          <small>{e.createdAt}</small>
                        </div>
                        <div className="role-record-meta">
                          <span className="role-status-pill">{e.status}</span>
                          <strong>{formatMoneyMinor(e.totalAmountWei, e.currency, e.rail)}</strong>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            onActionModal({
                              title: `Escrow: ${e.title}`,
                              description: "Manage escrow terms, funding, acceptance, and participant invitations.",
                              liveKind: "inspect_escrow",
                              recordId: e.id,
                            })
                          }
                        >
                          Manage
                        </button>
                      </article>
                    ))
                  )}
                </div>
              </section>

              <section className="card role-records-card">
                <div className="role-records-heading">
                  <div>
                    <h2 className="card-title">Recent Payments</h2>
                    <p>On-chain credits, funding, and settlements</p>
                  </div>
                  <button
                    type="button"
                    className="card-link"
                    onClick={() => onNavigate(role === "client" ? "transactions" : role === "freelancer" ? "earnings" : "payments")}
                  >
                    View all
                  </button>
                </div>
                <div className="role-record-list">
                  {payments.length === 0 ? (
                    <div className="role-empty-state">No payment records recorded yet.</div>
                  ) : (
                    payments.map((p) => (
                      <article className="role-record-row" key={p.id}>
                        <div className="role-record-main">
                          <strong>
                            {p.kind} · {p.escrowTitle}
                          </strong>
                          <small>
                            {p.providerPaymentId ? `Ref: ${p.providerPaymentId} · ` : ""}
                            {p.createdAt}
                          </small>
                        </div>
                        <div className="role-record-meta">
                          <span className="role-status-pill">{p.status}</span>
                          <strong>{formatMoneyMinor(p.amountWei, p.currency, p.rail)}</strong>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </section>
            </div>

            <div className="admin-col">
              <section className="card role-records-card">
                <div className="role-records-heading">
                  <div>
                    <h2 className="card-title">Upcoming Deadlines</h2>
                    <p>Work, review, negotiation, and arbiter timers</p>
                  </div>
                  <button type="button" className="card-link" onClick={() => onNavigate("milestones")}>
                    Milestones
                  </button>
                </div>
                <div className="role-record-list">
                  {deadlines.length === 0 ? (
                    <div className="role-empty-state">No pending deadlines.</div>
                  ) : (
                    deadlines.map((d) => (
                      <article className="role-record-row" key={d.id}>
                        <div className="role-record-main">
                          <strong>
                            {d.kind} · {d.escrowTitle}
                          </strong>
                          <span>{d.milestoneTitle ?? "Escrow timer"}</span>
                          <small>Due {d.dueAt}</small>
                        </div>
                        <span className="role-status-pill">{d.status}</span>
                      </article>
                    ))
                  )}
                </div>
              </section>

              <section className="card role-records-card">
                <div className="role-records-heading">
                  <div>
                    <h2 className="card-title">Open Disputes</h2>
                    <p>Tier 1 negotiation, Tier 2 AI, Tier 3 arbitration</p>
                  </div>
                  <button type="button" className="card-link" onClick={() => onNavigate("disputes")}>
                    Disputes
                  </button>
                </div>
                <div className="role-record-list">
                  {disputes.length === 0 ? (
                    <div className="role-empty-state">No open disputes.</div>
                  ) : (
                    disputes.map((dp) => (
                      <article className="role-record-row" key={dp.id}>
                        <div className="role-record-main">
                          <strong>
                            {dp.escrowTitle} · M{dp.milestoneIndex + 1}
                          </strong>
                          <span>Tier: {dp.onChainTier}</span>
                          <small>Opened {dp.openedAt}</small>
                        </div>
                        <div className="role-record-meta">
                          <span className="role-status-pill">{dp.status}</span>
                          <strong>{formatMoneyMinor(dp.frozenAmountWei, dp.currency)}</strong>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            onActionModal({
                              title: `Dispute: ${dp.escrowTitle} · M${dp.milestoneIndex + 1}`,
                              description: "Inspect negotiation offers and dispute status.",
                              liveKind: "inspect_dispute",
                              recordId: dp.id,
                            })
                          }
                        >
                          Manage
                        </button>
                      </article>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
