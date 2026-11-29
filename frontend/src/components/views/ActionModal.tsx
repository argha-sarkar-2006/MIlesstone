import React, { useEffect, useState } from "react";
import {
  createApiKey,
  createEscrowDraft,
  createWebhookEndpoint,
  inrRupeesToPaise,
  markNotificationRead,
} from "../../api";
import { useAuth } from "../../auth/AuthContext";
import { useLiveDashboard } from "../../roles/LiveDashboardContext";
import type { DashboardAction } from "../../types/dashboard";
import { Icon } from "../shared/Icons";
import {
  DisputeInspectView,
  EscrowInspectView,
  EvidenceInspectView,
  EvidenceUploadView,
  InvitationViews,
  MilestoneInspectView,
  PayoutWithdrawView,
} from "./LiveActionViews";

type Props = {
  modal: DashboardAction | null;
  onClose: () => void;
  onConfirm: (actionName: string) => void;
};

export function ActionModal({ modal, onClose, onConfirm }: Props) {
  const { status, linkWalletWithBrowser } = useAuth();
  const liveCtx = useLiveDashboard();
  const isLiveAction = status === "authenticated" && Boolean(modal?.liveKind);

  const [escrowTitle, setEscrowTitle] = useState("Website Redesign MVP");
  const [escrowRail, setEscrowRail] = useState<"PROVIDER_INR" | "TESTNET_SEPOLIA">("PROVIDER_INR");
  const [milestoneTitle, setMilestoneTitle] = useState("UI Prototype & Code");
  const [amountInr, setAmountInr] = useState("1000.00");
  const [amountWei, setAmountWei] = useState("5000000000000000");
  const [autoResolve, setAutoResolve] = useState(true);
  const [apiKeyName, setApiKeyName] = useState("Dashboard Automation Key");
  const [webhookUrl, setWebhookUrl] = useState("https://example.com/webhooks/milestonelock");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrMsg(null);
    setSubmitting(false);
  }, [modal]);

  if (!modal) return null;

  const completeLive = (msg: string) => {
    liveCtx?.triggerRefresh();
    onConfirm(msg);
  };

  const handleSimpleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal.liveKind) return;
    setSubmitting(true);
    setErrMsg(null);
    try {
      if (modal.liveKind === "create_escrow") {
        const minorAmount =
          escrowRail === "PROVIDER_INR" ? inrRupeesToPaise(amountInr) : amountWei.trim();
        const created = await createEscrowDraft({
          title: escrowTitle.trim(),
          rail: escrowRail,
          autoResolveEnabled: autoResolve,
          workWindowSeconds: 86400,
          reviewWindowSeconds: 86400,
          milestones: [
            {
              title: milestoneTitle.trim(),
              amountWei: minorAmount,
              acceptanceCriteria: [
                {
                  id: "c1",
                  text: "Deliver verified PDF/ZIP specification",
                  kind: "OBJECTIVE",
                  checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" },
                },
              ],
            },
          ],
        });
        completeLive(
          `Created ${escrowRail === "PROVIDER_INR" ? "Cashfree INR Sandbox" : "Sepolia"} draft "${created.title ?? escrowTitle.trim()}" (${created.status})`
        );
      } else if (modal.liveKind === "create_api_key") {
        const created = await createApiKey({
          name: apiKeyName.trim(),
          scopes: ["escrow:read", "escrow:write"],
        });
        completeLive(`Created API key ${created.prefix}... (secret: ${created.secret})`);
      } else if (modal.liveKind === "create_webhook") {
        const created = await createWebhookEndpoint({
          url: webhookUrl.trim(),
          description: "Dashboard registered webhook",
        });
        completeLive(`Webhook registered for ${created.endpoint.url}`);
      } else if (modal.liveKind === "link_wallet") {
        const address = await linkWalletWithBrowser();
        completeLive(`Linked SIWE wallet ${address}`);
      } else if (modal.liveKind === "mark_notification_read" && modal.recordId) {
        await markNotificationRead(modal.recordId);
        completeLive("Notification marked read");
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const renderLiveBody = () => {
    switch (modal.liveKind) {
      case "inspect_escrow":
        return <EscrowInspectView modal={modal} onSuccess={completeLive} />;
      case "inspect_milestone":
        return <MilestoneInspectView modal={modal} onSuccess={completeLive} />;
      case "inspect_dispute":
        return <DisputeInspectView modal={modal} onSuccess={completeLive} />;
      case "upload_evidence":
        return <EvidenceUploadView onSuccess={completeLive} />;
      case "inspect_evidence":
        return <EvidenceInspectView modal={modal} onSuccess={completeLive} />;
      case "withdraw_payout":
        return <PayoutWithdrawView onSuccess={completeLive} />;
      case "invite_participant":
        return <InvitationViews mode="invite" defaultRole={modal.defaultRole} onSuccess={completeLive} />;
      case "accept_invitation":
        return <InvitationViews mode="accept" onSuccess={completeLive} />;
      default:
        return (
          <form onSubmit={handleSimpleSubmit}>
            <div className="modal-body" style={{ display: "grid", gap: 12 }}>
              <p style={{ margin: 0 }}>{modal.description}</p>

              {modal.liveKind === "create_escrow" && (
                <>
                  <label className="form-field">
                    <span>Settlement Rail</span>
                    <select
                      value={escrowRail}
                      onChange={(e) => setEscrowRail(e.target.value as "PROVIDER_INR" | "TESTNET_SEPOLIA")}
                    >
                      <option value="PROVIDER_INR">Cashfree INR Sandbox (UPI / Card / Payouts V2)</option>
                      <option value="TESTNET_SEPOLIA">Ethereum Sepolia Testnet (Smart Contract)</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Escrow / Project Title</span>
                    <input value={escrowTitle} onChange={(e) => setEscrowTitle(e.target.value)} required minLength={2} />
                  </label>
                  <label className="form-field">
                    <span>Milestone 1 Title</span>
                    <input value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} required minLength={1} />
                  </label>
                  {escrowRail === "PROVIDER_INR" ? (
                    <label className="form-field">
                      <span>Milestone 1 Amount (₹ INR — Cashfree Sandbox)</span>
                      <input
                        value={amountInr}
                        onChange={(e) => setAmountInr(e.target.value)}
                        required
                        pattern="^\d+(\.\d{1,2})?$"
                        placeholder="1000.00"
                      />
                    </label>
                  ) : (
                    <label className="form-field">
                      <span>Milestone 1 Amount (wei)</span>
                      <input value={amountWei} onChange={(e) => setAmountWei(e.target.value)} required pattern="^[1-9][0-9]*$" />
                    </label>
                  )}
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                    <input type="checkbox" checked={autoResolve} onChange={(e) => setAutoResolve(e.target.checked)} />
                    <span>Enable per-escrow AI auto-resolution consent</span>
                  </label>
                </>
              )}

              {modal.liveKind === "create_api_key" && (
                <label className="form-field">
                  <span>API Key Name</span>
                  <input value={apiKeyName} onChange={(e) => setApiKeyName(e.target.value)} required minLength={1} />
                </label>
              )}

              {modal.liveKind === "create_webhook" && (
                <label className="form-field">
                  <span>HTTPS Endpoint URL</span>
                  <input type="url" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} required />
                </label>
              )}

              {errMsg && <div className="login-alert login-alert-error">{errMsg}</div>}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                {submitting ? "Submitting…" : modal.confirmLabel || "Submit"}
              </button>
            </div>
          </form>
        );
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="card-title">{modal.title}</h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: 30, padding: 0 }}
            onClick={onClose}
            aria-label="Close modal"
          >
            <Icon name="x" size={15} />
          </button>
        </div>

        {isLiveAction ? (
          renderLiveBody()
        ) : (
          <>
            <div className="modal-body">
              <p style={{ margin: "0 0 12px" }}>{modal.description}</p>
              {modal.bullets && modal.bullets.length > 0 && (
                <ul style={{ margin: "0 0 12px", paddingLeft: 18 }}>
                  {modal.bullets.map((b, i) => (
                    <li key={i} style={{ marginBottom: 4 }}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
              {modal.meta && (
                <div className="info-callout" style={{ marginTop: 8 }}>
                  {modal.meta}
                </div>
              )}
            </div>

            <div className="modal-footer">
              {modal.secondaryLabel && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onConfirm(modal.secondaryLabel ?? "Continue")}
                >
                  {modal.secondaryLabel}
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onConfirm(modal.confirmLabel || "Done")}
              >
                {modal.confirmLabel || "Confirm"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
