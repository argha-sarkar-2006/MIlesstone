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

type DraftCriterion = {
  id: string;
  text: string;
  kind: "OBJECTIVE" | "SUBJECTIVE";
  checkType: "FILE_PRESENT" | "FILE_COUNT_MIN";
  mime: string;
  fileCount: string;
};

type DraftMilestone = {
  title: string;
  description: string;
  amountWei: string;
  criteria: DraftCriterion[];
};

const makeCriterion = (): DraftCriterion => ({
  id: crypto.randomUUID(),
  text: "",
  kind: "SUBJECTIVE",
  checkType: "FILE_PRESENT",
  mime: "application/pdf",
  fileCount: "1",
});

const makeMilestone = (): DraftMilestone => ({ title: "", description: "", amountWei: "", criteria: [makeCriterion()] });

export function ActionModal({ modal, onClose, onConfirm }: Props) {
  const { status, linkWalletWithBrowser, session } = useAuth();
  const liveCtx = useLiveDashboard();
  const isLiveAction = status === "authenticated" && Boolean(modal?.liveKind);

  const [escrowTitle, setEscrowTitle] = useState("");
  const [escrowRail, setEscrowRail] = useState<"PROVIDER_INR" | "TESTNET_SEPOLIA">("PROVIDER_INR");
  const [escrowDescription, setEscrowDescription] = useState("");
  const [workDays, setWorkDays] = useState("7");
  const [reviewDays, setReviewDays] = useState("3");
  const [milestones, setMilestones] = useState<DraftMilestone[]>([makeMilestone()]);
  const [autoResolve, setAutoResolve] = useState(false);
  const [apiKeyName, setApiKeyName] = useState("Dashboard Automation Key");
  const [webhookUrl, setWebhookUrl] = useState("https://example.com/webhooks/milestonelock");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrMsg(null);
    setSubmitting(false);
    if (modal?.liveKind === "create_escrow") {
      setEscrowTitle("");
      setEscrowRail("PROVIDER_INR");
      setEscrowDescription("");
      setWorkDays("7");
      setReviewDays("3");
      setMilestones([makeMilestone()]);
      setAutoResolve(false);
    }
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
        const linkedWallet = session?.wallets[0];
        if (escrowRail === "TESTNET_SEPOLIA" && !linkedWallet) {
          throw new Error("Link a wallet in Settings before creating a client escrow draft.");
        }
        const workWindowSeconds = Math.floor(Number(workDays) * 86400);
        const reviewWindowSeconds = Math.floor(Number(reviewDays) * 86400);
        if (!Number.isFinite(workWindowSeconds) || workWindowSeconds < 60 || workWindowSeconds > 90 * 86400) {
          throw new Error("Work window must be between 1 minute and 90 days.");
        }
        if (!Number.isFinite(reviewWindowSeconds) || reviewWindowSeconds < 60 || reviewWindowSeconds > 90 * 86400) {
          throw new Error("Review window must be between 1 minute and 90 days.");
        }
        const preparedMilestones = milestones.map((milestone, index) => {
          const amount = escrowRail === "PROVIDER_INR"
            ? inrRupeesToPaise(milestone.amountWei)
            : milestone.amountWei.trim();
          if (!/^[1-9]\d{0,38}$/.test(amount) || BigInt(amount) > (1n << 128n) - 1n) {
            throw new Error(`Milestone ${index + 1} amount must be positive and fit the selected settlement rail.`);
          }
          const acceptanceCriteria = milestone.criteria.map((criterion, criterionIndex) => {
            const text = criterion.text.trim();
            if (!text) throw new Error(`Add acceptance criteria ${criterionIndex + 1} for milestone ${index + 1}.`);
            const checkMethod = criterion.kind === "SUBJECTIVE"
              ? null
              : criterion.checkType === "FILE_COUNT_MIN"
                ? { type: "FILE_COUNT_MIN" as const, n: Number(criterion.fileCount) }
                : { type: "FILE_PRESENT" as const, mime: criterion.mime.trim() };
            if (criterion.kind === "OBJECTIVE" && criterion.checkType === "FILE_COUNT_MIN" && (!Number.isInteger(Number(criterion.fileCount)) || Number(criterion.fileCount) < 1 || Number(criterion.fileCount) > 20)) {
              throw new Error(`Objective file count for milestone ${index + 1} must be between 1 and 20.`);
            }
            if (criterion.kind === "OBJECTIVE" && criterion.checkType === "FILE_PRESENT" && !criterion.mime.trim()) {
              throw new Error(`Choose a MIME type for the objective criteria on milestone ${index + 1}.`);
            }
            return { id: criterion.id, text, kind: criterion.kind, checkMethod };
          });
          return {
            title: milestone.title.trim(),
            description: milestone.description.trim() || undefined,
            amountWei: amount,
            acceptanceCriteria,
          };
        });
        const created = await createEscrowDraft({
          title: escrowTitle.trim(),
          description: escrowDescription.trim() || undefined,
          rail: escrowRail,
          autoResolveEnabled: autoResolve,
          workWindowSeconds,
          reviewWindowSeconds,
          milestones: preparedMilestones,
        });
        completeLive(`Created ${escrowRail === "PROVIDER_INR" ? "Cashfree INR Sandbox" : "Sepolia"} escrow draft "${escrowTitle.trim()}" (${created.status}). Invite a freelancer from Agreements before accepting terms.`);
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
                  <div className="info-callout">
                    This creates an unfunded escrow draft. Add a freelancer from Agreements and review the terms before funding.
                  </div>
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
                    <span>Project name</span>
                    <input value={escrowTitle} onChange={(e) => setEscrowTitle(e.target.value)} required minLength={2} maxLength={160} placeholder="e.g. Customer portal redesign" />
                  </label>
                  <label className="form-field">
                    <span>Project scope</span>
                    <textarea value={escrowDescription} onChange={(e) => setEscrowDescription(e.target.value)} rows={3} maxLength={4000} placeholder="Describe the goal, deliverables, and anything the freelancer should know." />
                  </label>
                  <div className="form-grid-two">
                    <label className="form-field">
                      <span>Work window (days)</span>
                      <input type="number" min="1" max="90" step="1" value={workDays} onChange={(e) => setWorkDays(e.target.value)} required />
                    </label>
                    <label className="form-field">
                      <span>Client review window (days)</span>
                      <input type="number" min="1" max="90" step="1" value={reviewDays} onChange={(e) => setReviewDays(e.target.value)} required />
                    </label>
                  </div>

                  <div className="form-section-heading">
                    <div><strong>Milestones</strong><span>{escrowRail === "PROVIDER_INR" ? "Amounts are in INR." : "Amounts are test ETH in wei."}</span></div>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={milestones.length >= 20} onClick={() => setMilestones((items) => [...items, makeMilestone()])}>Add milestone</button>
                  </div>

                  {milestones.map((milestone, index) => (
                    <fieldset className="draft-milestone" key={index}>
                      <legend>Milestone {index + 1}</legend>
                      {milestones.length > 1 && <button type="button" className="draft-remove" aria-label={`Remove milestone ${index + 1}`} onClick={() => setMilestones((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>}
                      <label className="form-field">
                        <span>Milestone name</span>
                        <input value={milestone.title} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} required minLength={1} maxLength={120} placeholder="e.g. Design system and key screens" />
                      </label>
                      <label className="form-field">
                        <span>Deliverable details <small>(optional)</small></span>
                        <textarea value={milestone.description} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, description: e.target.value } : item))} rows={2} maxLength={2000} placeholder="What should be delivered for this milestone?" />
                      </label>
                      <label className="form-field">
                        <span>{escrowRail === "PROVIDER_INR" ? "Milestone amount (₹ INR)" : "Milestone amount (wei)"}</span>
                        <input inputMode={escrowRail === "PROVIDER_INR" ? "decimal" : "numeric"} value={milestone.amountWei} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, amountWei: e.target.value } : item))} required pattern={escrowRail === "PROVIDER_INR" ? "^\\d+(\\.\\d{1,2})?$" : "^[1-9][0-9]{0,38}$"} placeholder={escrowRail === "PROVIDER_INR" ? "e.g. 1000.00" : "Enter a positive wei amount"} />
                      </label>

                      <div className="form-section-heading">
                        <div><strong>Acceptance criteria</strong><span>At least one criterion is required.</span></div>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={milestone.criteria.length >= 20} onClick={() => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: [...item.criteria, makeCriterion()] } : item))}>Add criterion</button>
                      </div>
                      {milestone.criteria.map((criterion, criterionIndex) => (
                        <div className="draft-criterion" key={criterion.id}>
                          <label className="form-field">
                            <span>What does acceptance require?</span>
                            <input value={criterion.text} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.map((entry, j) => j === criterionIndex ? { ...entry, text: e.target.value } : entry) } : item))} required maxLength={1000} placeholder="e.g. All agreed screens are implemented and reviewed" />
                          </label>
                          <div className="form-grid-two">
                            <label className="form-field">
                              <span>Criterion type</span>
                              <select value={criterion.kind} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.map((entry, j) => j === criterionIndex ? { ...entry, kind: e.target.value as DraftCriterion["kind"] } : entry) } : item))}>
                                <option value="SUBJECTIVE">Human review</option>
                                <option value="OBJECTIVE">Objective file check</option>
                              </select>
                            </label>
                            {criterion.kind === "OBJECTIVE" && (
                              <label className="form-field">
                                <span>Check method</span>
                                <select value={criterion.checkType} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.map((entry, j) => j === criterionIndex ? { ...entry, checkType: e.target.value as DraftCriterion["checkType"] } : entry) } : item))}>
                                  <option value="FILE_PRESENT">Required file type</option>
                                  <option value="FILE_COUNT_MIN">Minimum file count</option>
                                </select>
                              </label>
                            )}
                          </div>
                          {criterion.kind === "OBJECTIVE" && criterion.checkType === "FILE_PRESENT" && (
                            <label className="form-field"><span>Required MIME type</span><input value={criterion.mime} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.map((entry, j) => j === criterionIndex ? { ...entry, mime: e.target.value } : entry) } : item))} required placeholder="application/pdf" /></label>
                          )}
                          {criterion.kind === "OBJECTIVE" && criterion.checkType === "FILE_COUNT_MIN" && (
                            <label className="form-field"><span>Minimum files</span><input type="number" min="1" max="20" step="1" value={criterion.fileCount} onChange={(e) => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.map((entry, j) => j === criterionIndex ? { ...entry, fileCount: e.target.value } : entry) } : item))} required /></label>
                          )}
                          {milestone.criteria.length > 1 && <button type="button" className="draft-remove" onClick={() => setMilestones((items) => items.map((item, i) => i === index ? { ...item, criteria: item.criteria.filter((_, j) => j !== criterionIndex) } : item))}>Remove criterion</button>}
                        </div>
                      ))}
                    </fieldset>
                  ))}

                  <label className="consent-field">
                    <input type="checkbox" checked={autoResolve} onChange={(e) => setAutoResolve(e.target.checked)} />
                    <span><strong>Allow objective client-silence auto-resolution</strong><small>Optional consent. Leave unchecked to require human arbitration when a client is silent.</small></span>
                  </label>
                  {escrowRail === "TESTNET_SEPOLIA" && (!session?.wallets.length ? (
                    <div className="info-callout">
                      <span>A linked wallet is required before you can create this draft.</span>
                      <button type="button" className="btn btn-secondary btn-sm" disabled={submitting} onClick={async () => {
                        setSubmitting(true);
                        setErrMsg(null);
                        try {
                          await linkWalletWithBrowser();
                        } catch (err) {
                          setErrMsg(err instanceof Error ? err.message : "Wallet linking failed");
                        } finally {
                          setSubmitting(false);
                        }
                      }}>Link wallet</button>
                    </div>
                  ) : (
                    <div className="info-callout">Client wallet linked: {session.wallets[0].address.slice(0, 8)}…{session.wallets[0].address.slice(-6)}</div>
                  ))}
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
