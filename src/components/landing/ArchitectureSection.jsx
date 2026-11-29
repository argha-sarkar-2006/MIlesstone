import React from "react";

const CONTRACT_ADDR = "0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59";

const techStack = [
  { label: "Web & API", value: "Next.js App Router, TypeScript, Tailwind CSS, wagmi + viem + RainbowKit" },
  { label: "Data & Tenancy", value: "PostgreSQL + Prisma with organization-scoped Row-Level Security & integer minor units" },
  { label: "Durable Queues", value: "Transactional Outbox → Redis + BullMQ workers for SLA timers & retries" },
  { label: "Private Evidence", value: "S3-compatible private bucket, malware scanning, SHA-256 hashes & access logs" },
  { label: "Settlement Adapters", value: "SepoliaSettlementAdapter (MVP) · LicensedPaymentSettlementAdapter (Prod)" },
];

const invariants = [
  "Orig = Rel + Ref + Rem",
  "Hashes only on-chain",
  "Append-only audit log",
];

const entrypoints = `createEscrow(freelancer, amounts[], workWindow, reviewWindow)
accept(id) · submitProof(id, ref) · anchorEvidence(id, i, root)
approve(id) · reject(id, reason) · claimRefund(id)
proposeOffer() · recordAIReview() · autoRelease(id, aiPassed)
resolveDispute(ruling, arbiterSig, signerSig) · withdraw()`;

export function ArchitectureSection() {
  return (
    <section className="lp-section lp-section-light" id="architecture" style={{ background: "#fff" }}>
      <div className="lp-arch-layout">
        {/* Left column */}
        <div className="lp-arch-left">
          <div className="lp-section-label">ARCHITECTURE &amp; SECURITY INVARIANTS</div>
          <h2 className="lp-section-heading" style={{ maxWidth: 500 }}>
            Built as a modular monolith with isolated payment &amp; chain adapters.
          </h2>
          <p style={{ fontSize: 14.5, lineHeight: 1.65, color: "#64748b", marginBottom: 32, maxWidth: 480 }}>
            One normalized settlement domain model supports Ethereum Sepolia today and licensed payment-partner custody in production—so MilestoneLock never acts as an unregulated custodian.
          </p>

          {/* Tech stack table */}
          <div className="lp-arch-table">
            {techStack.map((row) => (
              <div key={row.label} className="lp-arch-row">
                <div className="lp-arch-row-label">{row.label}</div>
                <div className="lp-arch-row-value">{row.value}</div>
              </div>
            ))}
          </div>

          {/* Invariant badges */}
          <div className="lp-arch-invariants">
            {invariants.map((inv) => (
              <span key={inv} className="lp-arch-inv">
                <span className="lp-arch-inv-dot" />
                {inv}
              </span>
            ))}
          </div>
        </div>

        {/* Right column — Code card */}
        <div>
          <div className="lp-code-card">
            {/* Header */}
            <div className="lp-code-card-top">
              <span className="lp-code-card-name">MilestoneEscrow.sol</span>
              <span className="lp-code-sepolia-badge">
                <span style={{ width: 6, height: 6, background: "#10b981", borderRadius: "50%", display: "inline-block" }} />
                Sepolia Live
              </span>
            </div>

            {/* Address */}
            <div className="lp-code-section">
              <div className="lp-code-section-label">DEPLOYED SEPOLIA ADDRESS</div>
              <a
                href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDR}`}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-code-address"
                style={{ textDecoration: "none" }}
              >
                {CONTRACT_ADDR}
              </a>
            </div>

            {/* Entrypoints */}
            <div className="lp-code-section">
              <div className="lp-code-section-label">CORE ON-CHAIN ENTRYPOINTS &amp; SECURITY</div>
              <pre className="lp-code-entrypoints">{entrypoints}</pre>
            </div>

            {/* Footnote */}
            <div className="lp-code-footnote">
              Solidity ^0.8.24 · OpenZeppelin 5 (AccessControl, Pausable, ReentrancyGuard, EIP712){"\n"}
              Pull-only withdraw() even while paused · Disputed balances frozen against ordinary release
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
