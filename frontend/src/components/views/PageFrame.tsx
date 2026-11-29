import { useEffect, useMemo, useState } from "react";
import { fetchDashboardPage, type LiveDashboardPageData } from "../../api";
import { useAuth } from "../../auth/AuthContext";
import { useLiveDashboard } from "../../roles/LiveDashboardContext";
import type { RolePageAction } from "../../roles/roleTypes";
import type { LiveActionKind } from "../../types/dashboard";
import { Icon } from "../shared/Icons";

export type PageRecord = {
  id?: string;
  primary: string;
  secondary: string;
  status: string;
  amount?: string;
  detail?: string;
  actionLabel?: string;
};

export type WorkspacePageDefinition = {
  title: string;
  description: string;
  metrics: { label: string; value: string; note: string }[];
  records: PageRecord[];
  primaryAction?: { label: string; title: string; description: string; confirmLabel: string };
  rowAction?: { title: string; description: string; confirmLabel: string };
  icon?: string;
};

type Props = {
  page: WorkspacePageDefinition;
  searchQuery: string;
  onAction: (modal: RolePageAction) => void;
};

function inferLiveKind(pageKey: string, isPrimary: boolean): LiveActionKind | undefined {
  if (isPrimary) {
    if (pageKey === "projects" || pageKey === "agreements" || pageKey === "funding" || pageKey === "escrow") {
      return "create_escrow";
    }
    if (pageKey === "clients" || pageKey === "freelancers") return "invite_participant";
    if (pageKey === "submissions" || pageKey === "documents") return "upload_evidence";
    if (pageKey === "earnings" || pageKey === "payments" || pageKey === "transactions") return "withdraw_payout";
    if (pageKey === "team") return "create_api_key";
    if (pageKey === "settings") return "link_wallet";
    return undefined;
  }

  if (pageKey === "projects" || pageKey === "agreements" || pageKey === "funding" || pageKey === "escrow") {
    return "inspect_escrow";
  }
  if (pageKey === "clients" || pageKey === "freelancers") return "invite_participant";
  if (pageKey === "milestones" || pageKey === "reviews" || pageKey === "tasks" || pageKey === "submissions" || pageKey === "revisions") {
    return "inspect_milestone";
  }
  if (pageKey === "disputes") return "inspect_dispute";
  if (pageKey === "documents") return "inspect_evidence";
  if (pageKey === "earnings" || pageKey === "payments" || pageKey === "transactions") return "withdraw_payout";
  if (pageKey === "notifications") return "mark_notification_read";
  if (pageKey === "settings") return "create_webhook";
  return undefined;
}

export function PageFrame({ page, searchQuery, onAction }: Props) {
  const { status } = useAuth();
  const liveCtx = useLiveDashboard();
  const isLive = status === "authenticated" && Boolean(liveCtx);

  const [liveData, setLiveData] = useState<LiveDashboardPageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!isLive || !liveCtx) {
      setLiveData(null);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchDashboardPage(liveCtx.role, liveCtx.activePage)
      .then((res) => {
        if (!cancelled) setLiveData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load live page data");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLive, liveCtx?.role, liveCtx?.activePage, liveCtx?.refreshTick, reloadNonce]);

  const activeTitle = isLive && liveData ? liveData.title : page.title;
  const activeDescription = isLive && liveData ? liveData.description : page.description;
  const activeMetrics = isLive ? (liveData?.metrics ?? []) : page.metrics;
  const rawRecords: PageRecord[] = useMemo(() => {
    if (isLive) {
      return (liveData?.records ?? []).map((r) => ({
        id: r.id,
        primary: r.primary,
        secondary: r.secondary,
        status: r.status,
        amount: r.amount,
        detail: r.detail,
        actionLabel: liveCtx?.activePage === "notifications" && r.status === "UNREAD" ? "Mark read" : undefined,
      }));
    }
    return page.records;
  }, [isLive, liveData, page.records, liveCtx?.activePage]);

  const records = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return query
      ? rawRecords.filter((record) =>
          Object.values(record).some((value) => typeof value === "string" && value.toLocaleLowerCase().includes(query))
        )
      : rawRecords;
  }, [rawRecords, searchQuery]);

  const pageKey = liveCtx?.activePage ?? "";

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{activeTitle}</h1>
          <p className="page-subtitle">{activeDescription}</p>
        </div>
        <div className="page-actions">
          {isLive && pageKey === "agreements" && (
            <>
              {liveCtx?.role === "client" && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  onAction({
                    title: "Invite a freelancer",
                    description: "Create a time-limited invitation for a freelancer to join one of your escrow drafts.",
                    confirmLabel: "Create invitation",
                    liveKind: "invite_participant",
                    defaultRole: "FREELANCER",
                  })
                }
              >
                <span>Invite Freelancer</span>
              </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  onAction({
                    title: "Accept Invitation Token",
                    description: "Preview and accept an escrow or arbiter invitation token.",
                    confirmLabel: "Accept Invitation",
                    liveKind: "accept_invitation",
                  })
                }
              >
                <span>Accept Invite</span>
              </button>
            </>
          )}
          {isLive && pageKey === "settings" && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                onAction({
                  title: "Link Wallet (SIWE)",
                  description:
                    "Sign a Sign-In with Ethereum message in your browser wallet to link it. A linked wallet is required before creating, funding or accepting a Sepolia escrow.",
                  confirmLabel: "Link Wallet",
                  liveKind: "link_wallet",
                })
              }
            >
              <span>Link Wallet</span>
            </button>
          )}
          {isLive && pageKey === "settings" && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                onAction({
                  title: "Register Webhook Endpoint",
                  description: "Register an HTTPS endpoint for MilestoneLock webhook events.",
                  confirmLabel: "Create Webhook",
                  liveKind: "create_webhook",
                })
              }
            >
              <span>Add Webhook</span>
            </button>
          )}
          {page.primaryAction && (
            <button
              className="btn btn-primary"
              onClick={() =>
                onAction({
                  title: page.primaryAction!.title,
                  description: page.primaryAction!.description,
                  confirmLabel: page.primaryAction!.confirmLabel,
                  liveKind: isLive ? inferLiveKind(pageKey, true) : undefined,
                  defaultRole: pageKey === "clients" ? "CLIENT" : "FREELANCER",
                })
              }
            >
              <Icon name="plus" size={14} />
              <span>{page.primaryAction.label}</span>
            </button>
          )}
        </div>
      </div>

      {isLive && loading && (
        <div className="live-banner">
          <span>Loading records…</span>
        </div>
      )}

      {isLive && error && (
        <div className="live-banner live-banner-error">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReloadNonce((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}

      {activeMetrics.length > 0 && (
        <div className="role-page-summary">
          {activeMetrics.map((metric) => (
            <div className="card role-summary-card" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.note}</small>
            </div>
          ))}
        </div>
      )}

      <section className="card role-records-card">
        <div className="role-records-heading">
          <div>
            <h2 className="card-title">{activeTitle}</h2>
            <p>Records scoped to your account</p>
          </div>
          <span className="role-live-badge">ACTIVE</span>
        </div>

        <div className="role-record-list">
          {records.length === 0 ? (
            <div className="role-empty-state">
              {searchQuery
                ? `No records match “${searchQuery}”. Try a different search.`
                : loading
                  ? "Loading…"
                  : "No records found for this view yet."}
            </div>
          ) : (
            records.map((record, index) => (
              <article className="role-record-row" key={record.id ?? `${record.primary}-${index}`}>
                <div className="role-record-icon">
                  <Icon name={page.icon ?? "folder"} size={16} />
                </div>
                <div className="role-record-main">
                  <strong>{record.primary}</strong>
                  <span>{record.secondary}</span>
                  {record.detail && <small>{record.detail}</small>}
                </div>
                <div className="role-record-meta">
                  <span className="role-status-pill">{record.status}</span>
                  {record.amount && <strong>{record.amount}</strong>}
                </div>
                {(record.actionLabel || page.rowAction || (isLive && Boolean(inferLiveKind(pageKey, false)))) && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      onAction({
                        title: (page.rowAction?.title ?? "Manage {record}").replace("{record}", record.primary),
                        description: (page.rowAction?.description ?? "Review this live workspace record.")
                          .replace("{record}", record.primary)
                          .replace("{detail}", record.detail ?? record.secondary),
                        confirmLabel: record.actionLabel ?? page.rowAction?.confirmLabel ?? "Open details",
                        liveKind: isLive ? inferLiveKind(pageKey, false) : undefined,
                        recordId: record.id,
                        defaultRole: pageKey === "clients" ? "CLIENT" : "FREELANCER",
                      })
                    }
                  >
                    {record.actionLabel ?? "Manage"}
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      </section>

      <p className="role-integrity-note">
        <Icon name="lock" size={13} />{" "}
        Settlement authorization requires an independent settlement signer.
      </p>
    </div>
  );
}
