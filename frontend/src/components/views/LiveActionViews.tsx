import React, { useEffect, useState } from "react";
import {
  acceptEscrowTerms,
  acceptInvitation,
  acceptProviderEscrow,
  confirmEvidenceUpload,
  createMilestoneObjection,
  createMilestoneSubmission,
  decideProviderMilestone,
  discardEscrow,
  fetchDisputeDetail,
  fetchEscrowCaseRecords,
  fetchEscrowDetail,
  fetchMilestoneDetail,
  fetchMyPayouts,
  formatMoneyMinor,
  inrRupeesToPaise,
  fundProviderEscrow,
  getEvidenceDownloadUrl,
  getEvidenceVersion,
  inviteEscrowParticipant,
  listEscrows,
  prepareAcceptOffer,
  prepareEscrowTx,
  prepareMilestoneDecision,
  prepareProposeOffer,
  prepareSubmitProof,
  prepareWithdraw,
  previewInvitation,
  registerMyBeneficiary,
  requestEvidenceUpload,
  resolveProviderDispute,
  sendPreparedTransaction,
  submitProviderMilestone,
  uploadToPresignedUrl,
  verifyProviderEscrowFunding,
  type CaseChainRecordData,
  type DisputeDetailData,
  type EscrowCaseRecordsResponse,
  type EscrowDetailData,
  type MilestoneDetailData,
  type PayoutsSummaryData,
  type PreparedTxResponse,
} from "../../api";
import { openCashfreeSandboxCheckout } from "../../lib/cashfree";
import { useAuth } from "../../auth/AuthContext";
import type { DashboardAction } from "../../types/dashboard";

type ViewProps = {
  modal: DashboardAction;
  onSuccess: (message: string) => void;
};

function useWalletSelector() {
  const { session, linkWalletWithBrowser } = useAuth();
  const wallets = session?.wallets ?? [];
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");

  useEffect(() => {
    if (!walletId && wallets[0]?.id) setWalletId(wallets[0].id);
  }, [wallets, walletId]);

  return { wallets, walletId, setWalletId, linkWalletWithBrowser };
}

function shortHex(v: string | null | undefined, head = 8, tail = 6): string {
  if (!v) return "";
  return v.length <= head + tail + 3 ? v : `${v.slice(0, head)}...${v.slice(-tail)}`;
}

const CASE_RECORD_LABELS: Record<CaseChainRecordData["kind"], string> = {
  EVIDENCE_ANCHOR: "Evidence Anchor",
  DISPUTE_OPEN: "Dispute Opened",
  DISPUTE_RULING: "Dispute Ruling",
  PAYOUT_RECORD: "Payout Recorded",
};

function describeCaseRecord(rec: CaseChainRecordData): string {
  const a = rec.args ?? {};
  switch (rec.kind) {
    case "EVIDENCE_ANCHOR":
      return `Attempt #${a.attempt ?? 1} · Root ${shortHex(String(a.merkleRoot ?? ""))}`;
    case "DISPUTE_OPEN":
      return `Frozen ${formatMoneyMinor(String(a.frozenPaise ?? "0"), "INR")}`;
    case "DISPUTE_RULING":
      return `Freelancer ${formatMoneyMinor(String(a.freelancerPaise ?? "0"), "INR")} · Client ${formatMoneyMinor(
        String(a.clientPaise ?? "0"),
        "INR"
      )}`;
    case "PAYOUT_RECORD":
      return `Ref hash ${shortHex(String(a.payoutRefHash ?? ""))}`;
    default:
      return "";
  }
}

export function EscrowInspectView({ modal, onSuccess }: ViewProps) {
  const { wallets, walletId, setWalletId, linkWalletWithBrowser } = useWalletSelector();
  const [escrow, setEscrow] = useState<EscrowDetailData | null>(null);
  const [caseRecords, setCaseRecords] = useState<EscrowCaseRecordsResponse | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"CLIENT" | "FREELANCER">("FREELANCER");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    if (!modal.recordId) return;
    const [detail, proof] = await Promise.all([
      fetchEscrowDetail(modal.recordId),
      fetchEscrowCaseRecords(modal.recordId).catch(() => null),
    ]);
    setEscrow(detail);
    setCaseRecords(proof);
  };

  useEffect(() => {
    load().catch((e) => setErr(e instanceof Error ? e.message : "Failed to load escrow"));
  }, [modal.recordId]);

  const runAction = async (fn: () => Promise<string>) => {
    setBusy(true);
    setErr(null);
    try {
      const msg = await fn();
      onSuccess(msg);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const runPrepared = (action: "fund" | "accept" | "cancel" | "claim-refund") =>
    runAction(async () => {
      if (!escrow) throw new Error("Escrow not loaded");
      if (!walletId) throw new Error("Link and select a SIWE wallet first");
      const prep = await prepareEscrowTx(escrow.id, action, walletId);
      const hash = await sendPreparedTransaction(prep);
      return `Submitted ${action} tx ${hash.slice(0, 12)}...`;
    });

  if (!escrow) {
    return (
      <div className="modal-body">
        {err ? <div className="login-alert login-alert-error">{err}</div> : <p>Loading escrow #{modal.recordId}...</p>}
      </div>
    );
  }

  const isProviderInr = escrow.rail === "PROVIDER_INR";
  const chainEscrowId = escrow.onChainEscrowId ?? escrow.chain?.chainEscrowId;

  return (
    <div className="modal-body" style={{ display: "grid", gap: 12 }}>
      <div className="info-callout">
        <strong>{escrow.title}</strong> · Status: <strong>{escrow.status}</strong> · Rail:{" "}
        <strong>{isProviderInr ? "Cashfree INR Sandbox" : "Sepolia ETH"}</strong>
        {isProviderInr
          ? escrow.providerEscrowRef
            ? ` · Cashfree Order: ${escrow.providerEscrowRef} (${escrow.providerOrderStatus ?? "CREATED"})`
            : " · Cashfree order not initiated"
          : chainEscrowId !== null && chainEscrowId !== undefined
          ? ` · On-chain #${chainEscrowId}`
          : " · Off-chain draft"}
      </div>

      <div style={{ fontSize: 12.5 }}>
        <strong>Milestones ({escrow.milestones.length}):</strong>
        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
          {escrow.milestones.map((m) => (
            <li key={m.id}>
              M{m.index + 1}: {m.title} — {m.status} (
              {formatMoneyMinor(m.amountWei ?? m.amount, escrow.currency, escrow.rail)})
            </li>
          ))}
        </ul>
      </div>

      {!isProviderInr && (
        <label className="form-field">
          <span>Signing Wallet (SIWE linked)</span>
          <div style={{ display: "flex", gap: 8 }}>
            <select value={walletId} onChange={(e) => setWalletId(e.target.value)} style={{ flex: 1 }}>
              {wallets.length === 0 && <option value="">No wallet linked</option>}
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.address} (chain {w.chainId})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => void runAction(async () => `Linked wallet ${await linkWalletWithBrowser()}`)}
            >
              Link Wallet
            </button>
          </div>
        </label>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy || escrow.status !== "DRAFT"}
          onClick={() =>
            void runAction(async () => {
              const res = await acceptEscrowTerms(escrow.id, escrow.version, escrow.termsHash ?? undefined);
              return `Escrow terms accepted (${res.status})`;
            })
          }
        >
          Accept Terms
        </button>
        {isProviderInr ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || escrow.status !== "AWAITING_FUNDING"}
              onClick={() =>
                void runAction(async () => {
                  const order = await fundProviderEscrow(escrow.id);
                  const checkout = await openCashfreeSandboxCheckout({
                    paymentSessionId: order.paymentSessionId,
                    environment: order.environment,
                  });
                  if (checkout.error) {
                    throw new Error(checkout.error);
                  }
                  const verified = await verifyProviderEscrowFunding(escrow.id);
                  return verified.paid
                    ? `Cashfree order ${verified.orderId} PAID · Escrow is now ${verified.escrowStatus}`
                    : `Cashfree order ${verified.orderId} status: ${verified.orderStatus}`;
                })
              }
            >
              Pay INR via Cashfree Sandbox
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !escrow.providerEscrowRef}
              onClick={() =>
                void runAction(async () => {
                  const verified = await verifyProviderEscrowFunding(escrow.id);
                  return verified.paid
                    ? `Verified Cashfree PAID (${verified.orderId}) · Escrow ${verified.escrowStatus}`
                    : `Cashfree Order ${verified.orderId}: ${verified.orderStatus}`;
                })
              }
            >
              Verify Cashfree Payment
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !["FUNDED", "AWAITING_ACCEPTANCE"].includes(escrow.status)}
              onClick={() =>
                void runAction(async () => {
                  const res = await acceptProviderEscrow(escrow.id);
                  return `INR Escrow accepted (${res.status})`;
                })
              }
            >
              Freelancer Accept (INR)
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !walletId} onClick={() => void runPrepared("fund")}>
              Fund Escrow (On-Chain)
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !walletId} onClick={() => void runPrepared("accept")}>
              Freelancer Accept
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !walletId} onClick={() => void runPrepared("cancel")}>
              Cancel
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !walletId} onClick={() => void runPrepared("claim-refund")}>
              Claim Refund
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy || !["DRAFT", "AWAITING_FUNDING"].includes(escrow.status)}
          onClick={() =>
            void runAction(async () => {
              await discardEscrow(escrow.id);
              return "Escrow draft discarded";
            })
          }
        >
          Discard Draft
        </button>
      </div>

      {isProviderInr && (
        <div
          style={{
            borderTop: "1px solid var(--border-subtle, #e5e7eb)",
            paddingTop: 10,
            display: "grid",
            gap: 8,
            fontSize: 12.5,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div>
              <strong>On-Chain Proof (Sepolia CaseRegistry)</strong>
              {caseRecords?.contract && (
                <>
                  {" · "}
                  <a
                    href={`https://sepolia.etherscan.io/address/${caseRecords.contract}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {shortHex(caseRecords.contract)} ↗
                  </a>
                </>
              )}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => void load().catch((e) => setErr(e instanceof Error ? e.message : "Failed to refresh"))}
            >
              Refresh
            </button>
          </div>

          {!caseRecords || caseRecords.records.length === 0 ? (
            <div className="info-callout" style={{ margin: 0 }}>
              No evidence anchors or dispute records notarized on-chain yet. Submitting a milestone or
              opening/resolving a dispute anchors a tamper-evident proof on Sepolia.
            </div>
          ) : (
            <div style={{ display: "grid", gap: 6 }}>
              {caseRecords.records.map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 8px",
                    border: "1px solid var(--border-subtle, #e5e7eb)",
                    borderRadius: 6,
                  }}
                >
                  <div style={{ display: "grid", gap: 2 }}>
                    <div>
                      <strong>{CASE_RECORD_LABELS[rec.kind] ?? rec.kind}</strong> · M{rec.milestoneIndex + 1} ·{" "}
                      <span className="role-status-pill">{rec.status}</span>
                    </div>
                    <div style={{ opacity: 0.8 }}>{describeCaseRecord(rec)}</div>
                  </div>
                  <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {rec.explorerUrl ? (
                      <a href={rec.explorerUrl} target="_blank" rel="noopener noreferrer">
                        {shortHex(rec.txHash)} ↗
                      </a>
                    ) : (
                      <span style={{ opacity: 0.7 }}>
                        {rec.status === "FAILED" ? "Relay failed" : "Relaying to Sepolia..."}
                      </span>
                    )}
                    {rec.blockNumber && <div style={{ fontSize: 11, opacity: 0.7 }}>Block #{rec.blockNumber}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ borderTop: "1px solid var(--border-subtle, #e5e7eb)", paddingTop: 10, display: "grid", gap: 8 }}>
        <strong style={{ fontSize: 12.5 }}>Invite Participant</strong>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "CLIENT" | "FREELANCER")}>
            <option value="FREELANCER">FREELANCER</option>
            <option value="CLIENT">CLIENT</option>
          </select>
          <input
            type="email"
            placeholder={inviteRole === "CLIENT" ? "client@email.com (required)" : "participant@email.com (optional)"}
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required={inviteRole === "CLIENT"}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy || (inviteRole === "CLIENT" && !inviteEmail.trim())}
            onClick={() =>
              void runAction(async () => {
                const inv = await inviteEscrowParticipant(escrow.id, {
                  role: inviteRole,
                  ...(inviteEmail.trim() ? { email: inviteEmail.trim() } : {}),
                });
                return inv.emailSent
                  ? `Invite link & credentials emailed to ${inviteEmail.trim()} (token: ${inv.token})`
                  : `Invite token issued: ${inv.token} (expires ${inv.expiresAt})`;
              })
            }
          >
            Create Invite
          </button>
        </div>
      </div>

      {err && <div className="login-alert login-alert-error">{err}</div>}
    </div>
  );
}

export function MilestoneInspectView({ modal, onSuccess }: ViewProps) {
  const { wallets, walletId, setWalletId } = useWalletSelector();
  const [ms, setMs] = useState<MilestoneDetailData | null>(null);
  const [reason, setReason] = useState("Deliverable requires changes per criteria");
  const [reasonCode, setReasonCode] = useState("REV_QUALITY");
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [evidenceVersionId, setEvidenceVersionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!modal.recordId) return;
    fetchMilestoneDetail(modal.recordId)
      .then(setMs)
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load milestone"));
  }, [modal.recordId]);

  const exec = async (fn: () => Promise<string>) => {
    setBusy(true);
    setErr(null);
    try {
      onSuccess(await fn());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (!ms) {
    return (
      <div className="modal-body">
        {err ? <div className="login-alert login-alert-error">{err}</div> : <p>Loading milestone...</p>}
      </div>
    );
  }

  const isInr = ms.currency === "INR";

  return (
    <div className="modal-body" style={{ display: "grid", gap: 12 }}>
      <div className="info-callout">
        <strong>M{ms.index + 1}: {ms.title}</strong> · {ms.status} ·{" "}
        {formatMoneyMinor(ms.amount, ms.currency)} · Rejections: {ms.rejections}/2
      </div>

      {!isInr && (
        <label className="form-field">
          <span>Wallet</span>
          <select value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            {wallets.length === 0 && <option value="">No wallet linked</option>}
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>{w.address}</option>
            ))}
          </select>
        </label>
      )}

      <label className="form-field">
        <span>Revision / Dispute Reason</span>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            <option value="REV_QUALITY">REV_QUALITY</option>
            <option value="REV_INCOMPLETE">REV_INCOMPLETE</option>
            <option value="REV_CRITERIA_UNMET">REV_CRITERIA_UNMET</option>
            <option value="REV_SCOPE">REV_SCOPE</option>
            <option value="REV_OTHER">REV_OTHER</option>
          </select>
          <input value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: 1 }} />
        </div>
      </label>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {isInr ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || ms.status !== "SUBMITTED"}
              onClick={() =>
                void exec(async () => {
                  const res = await decideProviderMilestone(ms.id, "approve");
                  return `Cashfree Payout triggered (${res.settlementRef ?? res.status})`;
                })
              }
            >
              Approve &amp; Cashfree Payout
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || ms.status !== "SUBMITTED"}
              onClick={() =>
                void exec(async () => {
                  const res = await decideProviderMilestone(ms.id, "request-revision", { reasonCode, reason });
                  return `INR milestone status: ${res.status}`;
                })
              }
            >
              Request Revision
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || ms.status !== "SUBMITTED"}
              onClick={() =>
                void exec(async () => {
                  const res = await decideProviderMilestone(ms.id, "dispute", { reasonCode, reason });
                  return `INR dispute opened (${res.disputeId ?? res.status})`;
                })
              }
            >
              Open INR Dispute
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !walletId}
              onClick={() =>
                void exec(async () => {
                  const prep = await prepareMilestoneDecision(ms.id, "approve", { walletId });
                  const hash = await sendPreparedTransaction(prep);
                  return `Milestone approved tx ${hash.slice(0, 12)}...`;
                })
              }
            >
              Approve (On-Chain)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !walletId}
              onClick={() =>
                void exec(async () => {
                  const prep = await prepareMilestoneDecision(ms.id, "request-revision", { walletId, reasonCode, reason });
                  const hash = await sendPreparedTransaction(prep);
                  return `Revision requested tx ${hash.slice(0, 12)}...`;
                })
              }
            >
              Request Revision
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() =>
                void exec(async () => {
                  await createMilestoneObjection(ms.id, reason);
                  return "Client objection recorded (blocks auto-release)";
                })
              }
            >
              Record Objection
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !walletId}
              onClick={() =>
                void exec(async () => {
                  const prep = await prepareMilestoneDecision(ms.id, "dispute", { walletId, reasonCode, reason });
                  const hash = await sendPreparedTransaction(prep);
                  return `Dispute opened tx ${hash.slice(0, 12)}...`;
                })
              }
            >
              Open Dispute
            </button>
          </>
        )}
      </div>

      <div style={{ borderTop: "1px solid var(--border-subtle, #e5e7eb)", paddingTop: 10, display: "grid", gap: 8 }}>
        <strong style={{ fontSize: 12.5 }}>Freelancer Deliverable Submission</strong>
        <input
          placeholder={isInr ? "Verified Evidence Version UUID (optional for INR demo)" : "Verified Evidence Version UUID"}
          value={evidenceVersionId}
          onChange={(e) => setEvidenceVersionId(e.target.value)}
        />
        <input
          placeholder={isInr ? "Delivery summary / GitHub PR / Figma link" : "Submission notes (optional)"}
          value={submissionNotes}
          onChange={(e) => setSubmissionNotes(e.target.value)}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isInr ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || (!submissionNotes.trim() && !evidenceVersionId.trim())}
              onClick={() =>
                void exec(async () => {
                  const res = await submitProviderMilestone(ms.id, {
                    ...(submissionNotes.trim() ? { notes: submissionNotes.trim() } : {}),
                    ...(evidenceVersionId.trim() ? { evidenceVersionIds: [evidenceVersionId.trim()] } : {}),
                  });
                  return `Submitted INR deliverable attempt #${res.attempt} (${res.status})`;
                })
              }
            >
              Submit Deliverable (INR)
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !evidenceVersionId.trim()}
              onClick={() =>
                void exec(async () => {
                  const sub = await createMilestoneSubmission(ms.id, {
                    evidenceVersionIds: [evidenceVersionId.trim()],
                    ...(submissionNotes.trim() ? { notes: submissionNotes.trim() } : {}),
                  });
                  if (!walletId) {
                    return `Submission #${sub.attempt} created (${sub.id}); link wallet to call submitProof`;
                  }
                  const prep = await prepareSubmitProof(ms.id, sub.id, walletId);
                  const hash = await sendPreparedTransaction(prep);
                  return `Submitted deliverable proof on-chain tx ${hash.slice(0, 12)}...`;
                })
              }
            >
              Create Submission &amp; Submit Proof
            </button>
          )}
        </div>
      </div>

      {err && <div className="login-alert login-alert-error">{err}</div>}
    </div>
  );
}

export function DisputeInspectView({ modal, onSuccess }: ViewProps) {
  const { wallets, walletId, setWalletId } = useWalletSelector();
  const [dispute, setDispute] = useState<DisputeDetailData | null>(null);
  const [awardWei, setAwardWei] = useState("2500000000000000");
  const [awardInr, setAwardInr] = useState("");
  const [rulingSummary, setRulingSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!modal.recordId) return;
    fetchDisputeDetail(modal.recordId)
      .then((d) => {
        setDispute(d);
        setAwardWei((BigInt(d.frozenAmount) / 2n).toString());
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load dispute"));
  }, [modal.recordId]);

  const exec = async (prepFn: () => Promise<PreparedTxResponse>, label: string) => {
    setBusy(true);
    setErr(null);
    try {
      const prep = await prepFn();
      const hash = await sendPreparedTransaction(prep);
      onSuccess(`${label} tx ${hash.slice(0, 12)}...`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (!dispute) {
    return (
      <div className="modal-body">
        {err ? <div className="login-alert login-alert-error">{err}</div> : <p>Loading dispute...</p>}
      </div>
    );
  }

  const isInrDispute = dispute.currency === "INR";

  return (
    <div className="modal-body" style={{ display: "grid", gap: 12 }}>
      <div className="info-callout">
        <strong>Status: {dispute.status}</strong> · Tier: {dispute.onChainTier} · Frozen:{" "}
        {formatMoneyMinor(dispute.frozenAmount, dispute.currency)}
      </div>

      {isInrDispute ? (
        <div style={{ display: "grid", gap: 10 }}>
          <label className="form-field">
            <span>Freelancer award (₹, out of {formatMoneyMinor(dispute.frozenAmount, "INR")} frozen)</span>
            <input value={awardInr} placeholder="e.g. 3500" onChange={(e) => setAwardInr(e.target.value)} />
          </label>
          {(() => {
            try {
              const fl = BigInt(inrRupeesToPaise(awardInr || "0"));
              const cl = BigInt(dispute.frozenAmount) - fl;
              return (
                <div className="info-callout">
                  Freelancer gets {formatMoneyMinor(fl.toString(), "INR")} (Cashfree payout) · Client gets{" "}
                  {formatMoneyMinor((cl < 0n ? 0n : cl).toString(), "INR")} (refund)
                </div>
              );
            } catch {
              return null;
            }
          })()}
          <label className="form-field">
            <span>Ruling summary (its hash is recorded on-chain)</span>
            <input
              value={rulingSummary}
              placeholder="Why this split is fair, referencing the evidence"
              onChange={(e) => setRulingSummary(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || !awardInr.trim() || !rulingSummary.trim()}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                const res = await resolveProviderDispute(dispute.id, {
                  freelancerAmountPaise: inrRupeesToPaise(awardInr),
                  resolutionSummary: rulingSummary.trim(),
                });
                onSuccess(`Dispute settled via Cashfree (${res.settlementRef}); ruling recorded on-chain`);
              } catch (e) {
                setErr(e instanceof Error ? e.message : "Resolution failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            Settle Split via Cashfree (Transfer + Refund)
          </button>
        </div>
      ) : (
        <>
          <label className="form-field">
            <span>Wallet</span>
            <select value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {wallets.length === 0 && <option value="">No wallet linked</option>}
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.address}</option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Proposed Freelancer Award (wei)</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={awardWei} onChange={(e) => setAwardWei(e.target.value)} style={{ flex: 1 }} />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy || !walletId}
                onClick={() => void exec(() => prepareProposeOffer(dispute.id, walletId, awardWei.trim()), "Proposed settlement offer")}
              >
                Propose Offer
              </button>
            </div>
          </label>

          {dispute.offers.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong style={{ fontSize: 12.5 }}>Settlement Offers:</strong>
              {dispute.offers.map((o) => (
                <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5 }}>
                  <span>
                    {o.proposedByRole}: {o.freelancerAmount} wei / {o.clientAmount} wei ({o.status})
                  </span>
                  {o.status === "STANDING" && walletId && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => void exec(() => prepareAcceptOffer(dispute.id, o.id, walletId), "Accepted offer")}
                    >
                      Accept Offer
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {err && <div className="login-alert login-alert-error">{err}</div>}
    </div>
  );
}

export function EvidenceUploadView({ onSuccess }: { onSuccess: (msg: string) => void }) {
  const [targetType, setTargetType] = useState<"milestoneId" | "disputeId">("milestoneId");
  const [targetId, setTargetId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !targetId.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const presigned = await requestEvidenceUpload({
        target: targetType === "milestoneId" ? { milestoneId: targetId.trim() } : { disputeId: targetId.trim() },
        filename: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
      });
      await uploadToPresignedUrl(presigned.url, presigned.fields, file);
      const confirmed = await confirmEvidenceUpload(presigned.versionId);
      onSuccess(`Uploaded & queued scan for version ${confirmed.id} (${confirmed.status})`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleUpload} className="modal-body" style={{ display: "grid", gap: 12 }}>
      <label className="form-field">
        <span>Target Type</span>
        <select value={targetType} onChange={(e) => setTargetType(e.target.value as "milestoneId" | "disputeId")}>
          <option value="milestoneId">Milestone Deliverable</option>
          <option value="disputeId">Dispute Evidence</option>
        </select>
      </label>
      <label className="form-field">
        <span>{targetType === "milestoneId" ? "Milestone UUID" : "Dispute UUID"}</span>
        <input value={targetId} onChange={(e) => setTargetId(e.target.value)} required placeholder="UUID from Milestones or Disputes page" />
      </label>
      <label className="form-field">
        <span>File</span>
        <input type="file" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {err && <div className="login-alert login-alert-error">{err}</div>}
      <div className="modal-footer" style={{ padding: 0 }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !file}>
          {busy ? "Uploading..." : "Upload & Scan Evidence"}
        </button>
      </div>
    </form>
  );
}

export function EvidenceInspectView({ modal, onSuccess }: ViewProps) {
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof getEvidenceVersion>> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!modal.recordId) return;
    getEvidenceVersion(modal.recordId).then(setMeta).catch((e) => setErr(e instanceof Error ? e.message : "Failed"));
  }, [modal.recordId]);

  const handleDownload = async () => {
    if (!modal.recordId) return;
    try {
      const res = await getEvidenceDownloadUrl(modal.recordId);
      window.open(res.url, "_blank", "noopener,noreferrer");
      onSuccess("Opened signed evidence download URL");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Download failed");
    }
  };

  return (
    <div className="modal-body" style={{ display: "grid", gap: 12 }}>
      {meta ? (
        <>
          <div className="info-callout">
            <strong>{meta.originalFilename}</strong> (v{meta.version}) · Status: {meta.status} · SHA-256: {meta.sha256 ?? "pending"}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleDownload()}>
            Open Signed Download URL
          </button>
        </>
      ) : (
        <p>{err ?? "Loading evidence metadata..."}</p>
      )}
      {err && <div className="login-alert login-alert-error">{err}</div>}
    </div>
  );
}

export function PayoutWithdrawView({ onSuccess }: { onSuccess: (msg: string) => void }) {
  const [payouts, setPayouts] = useState<PayoutsSummaryData | null>(null);
  const [benName, setBenName] = useState("Demo Freelancer");
  const [benPhone, setBenPhone] = useState("9876543210");
  const [benVpa, setBenVpa] = useState("success@upi");
  const [benAcct, setBenAcct] = useState("");
  const [benIfsc, setBenIfsc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetchMyPayouts()
      .then((res) => {
        setPayouts(res);
        if (res.beneficiary) {
          setBenName(res.beneficiary.beneficiaryName);
          if (res.beneficiary.vpa) setBenVpa(res.beneficiary.vpa);
          if (res.beneficiary.ifsc) setBenIfsc(res.beneficiary.ifsc);
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load payouts"));
  }, []);

  const doWithdraw = async (walletId: string, deploymentId: string) => {
    setBusy(true);
    setErr(null);
    try {
      const prep = await prepareWithdraw(walletId, deploymentId);
      const hash = await sendPreparedTransaction(prep);
      onSuccess(`Submitted withdraw() tx ${hash.slice(0, 12)}...`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Withdraw failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const saved = await registerMyBeneficiary({
        beneficiaryName: benName.trim(),
        phone: benPhone.trim(),
        ...(benVpa.trim() ? { vpa: benVpa.trim() } : {}),
        ...(benAcct.trim() && benIfsc.trim()
          ? { bankAccountNumber: benAcct.trim(), bankIfsc: benIfsc.trim() }
          : {}),
      });
      onSuccess(`Cashfree beneficiary registered (${saved.cashfreeBeneficiaryId})`);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Beneficiary registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-body" style={{ display: "grid", gap: 14 }}>
      <form
        onSubmit={handleSaveBeneficiary}
        style={{
          border: "1px solid var(--border-subtle, #e5e7eb)",
          borderRadius: 8,
          padding: 12,
          display: "grid",
          gap: 8,
        }}
      >
        <strong style={{ fontSize: 13 }}>Cashfree INR Payout Beneficiary (Sandbox)</strong>
        {payouts?.beneficiary && (
          <div className="info-callout" style={{ fontSize: 12 }}>
            Registered: <strong>{payouts.beneficiary.cashfreeBeneficiaryId}</strong> ·{" "}
            {payouts.beneficiary.vpa || `****${payouts.beneficiary.accountLast4 ?? ""}`} ({payouts.beneficiary.status})
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <input value={benName} onChange={(e) => setBenName(e.target.value)} placeholder="Account Holder Name" required />
          <input value={benPhone} onChange={(e) => setBenPhone(e.target.value)} placeholder="Phone (10 digits)" required />
        </div>
        <input value={benVpa} onChange={(e) => setBenVpa(e.target.value)} placeholder="UPI VPA (e.g. success@upi)" />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <input value={benAcct} onChange={(e) => setBenAcct(e.target.value)} placeholder="Bank Account No (optional)" />
          <input value={benIfsc} onChange={(e) => setBenIfsc(e.target.value)} placeholder="IFSC e.g. HDFC0000001" />
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? "Saving..." : "Save Cashfree Payout Beneficiary"}
        </button>
      </form>

      {!payouts ? (
        <p>{err ?? "Loading balances & payment history..."}</p>
      ) : (
        <>
          {payouts.balances.map((b) => (
            <div key={`${b.walletId}-${b.deploymentId}`} className="info-callout" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>
                {b.walletAddress.slice(0, 10)}... (chain {b.chainId}): <strong>{b.claimableWei} wei</strong>
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy || BigInt(b.claimableWei) === 0n}
                onClick={() => void doWithdraw(b.walletId, b.deploymentId)}
              >
                Withdraw
              </button>
            </div>
          ))}
          {payouts.payments.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <strong style={{ fontSize: 12.5 }}>Recent Releases &amp; Refunds:</strong>
              {payouts.payments.map((p) => (
                <div key={p.id} className="info-callout" style={{ fontSize: 12 }}>
                  <strong>{p.escrowTitle}</strong> · {formatMoneyMinor(p.amountWei, p.currency, p.rail)} · {p.statusLabel}
                  {p.providerPaymentId ? ` · Ref: ${p.providerPaymentId}` : ""}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {err && <div className="login-alert login-alert-error">{err}</div>}
    </div>
  );
}

export function InvitationViews({
  mode,
  defaultRole,
  onSuccess,
}: {
  mode: "invite" | "accept";
  defaultRole?: "CLIENT" | "FREELANCER";
  onSuccess: (msg: string) => void;
}) {
  const { wallets } = useWalletSelector();
  const [escrows, setEscrows] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [escrowId, setEscrowId] = useState("");
  const [role, setRole] = useState<"CLIENT" | "FREELANCER">(defaultRole ?? "FREELANCER");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<{ purpose: string; escrowId: string | null; email: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === "invite") {
      listEscrows()
        .then((rows) => {
          setEscrows(rows);
          if (rows[0]?.id) setEscrowId(rows[0].id);
        })
        .catch(() => {});
    }
  }, [mode]);

  if (mode === "invite") {
    return (
      <form
        className="modal-body"
        style={{ display: "grid", gap: 12 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const res = await inviteEscrowParticipant(escrowId, { role, ...(email.trim() ? { email: email.trim() } : {}) });
            onSuccess(
              res.emailSent
                ? `Invite link & credentials emailed to ${email.trim()} (token: ${res.token})`
                : `Invitation token created: ${res.token}`
            );
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : "Invite failed");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="form-field">
          <span>Escrow</span>
          <select value={escrowId} onChange={(e) => setEscrowId(e.target.value)} required>
            {escrows.length === 0 && <option value="">No escrows available</option>}
            {escrows.map((e) => (
              <option key={e.id} value={e.id}>{e.title} ({e.status})</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Participant Role</span>
          <select value={role} onChange={(e) => setRole(e.target.value as "CLIENT" | "FREELANCER")}>
            <option value="FREELANCER">FREELANCER</option>
            <option value="CLIENT">CLIENT</option>
          </select>
        </label>
        <label className="form-field">
          <span>{role === "CLIENT" ? "Client Email (required — receives invite link & temp password)" : "Email (optional)"}</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required={role === "CLIENT"}
            placeholder={role === "CLIENT" ? "client@example.com" : "partner@example.com"}
          />
        </label>
        {err && <div className="login-alert login-alert-error">{err}</div>}
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !escrowId}>
          {busy ? "Creating..." : "Create Invitation"}
        </button>
      </form>
    );
  }

  return (
    <div className="modal-body" style={{ display: "grid", gap: 12 }}>
      <label className="form-field">
        <span>Invitation Token</span>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste invitation token" style={{ flex: 1 }} />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!token.trim() || busy}
            onClick={async () => {
              setErr(null);
              try {
                setPreview(await previewInvitation(token.trim()));
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : "Preview failed");
              }
            }}
          >
            Preview
          </button>
        </div>
      </label>
      {preview && (
        <div className="info-callout">
          Role: {preview.purpose} · Escrow: {preview.escrowId ?? "Platform"}
        </div>
      )}
      {err && <div className="login-alert login-alert-error">{err}</div>}
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={!token.trim() || busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            const res = await acceptInvitation(token.trim(), wallets[0]?.id);
            onSuccess(`Accepted invitation${res.escrowId ? ` for escrow ${res.escrowId}` : ""}`);
          } catch (ex) {
            setErr(ex instanceof Error ? ex.message : "Accept failed");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Accepting..." : "Accept Invitation"}
      </button>
    </div>
  );
}
