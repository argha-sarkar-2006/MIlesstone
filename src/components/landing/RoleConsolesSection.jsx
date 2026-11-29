import React from "react";

const UsersIcon = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);

const BankIcon = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/>
    <line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/>
    <line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>
  </svg>
);

const ClipboardIcon = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
    <rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 12 2 2 4-4"/>
  </svg>
);

const ScaleIcon = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <line x1="12" y1="3" x2="12" y2="21"/><path d="M3 12l9-9 9 9"/>
    <path d="M3 18h18"/><path d="M3 18c0-3 3-6 6-6s6 3 6 6"/>
    <path d="M15 18c0-3 3-6 6-6"/>
  </svg>
);

const LockIcon2 = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
);

const ShieldIcon = () => (
  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
);

const roles = [
  {
    icon: <UsersIcon />,
    consoleType: "AGENCY WORKSPACE",
    title: "Organization Admin",
    desc: "Creates projects & agreements, defines milestones & acceptance criteria, invites participants, and tracks escrow & SLA health.",
    cannot: "Cannot: Override a disputed award or release funds unilaterally",
  },
  {
    icon: <BankIcon />,
    consoleType: "PAYER CONSOLE",
    title: "Client Dashboard",
    desc: "Reviews terms, funds milestones upfront, inspects submitted deliverables against criteria, approves, requests revisions, or disputes.",
    cannot: "Cannot: Alter evidence history or bypass settlement authorization",
  },
  {
    icon: <ClipboardIcon />,
    consoleType: "DELIVERY CONSOLE",
    title: "Freelancer Dashboard",
    desc: "Verifies locked funds before work starts, uploads hashed evidence, responds to revisions, and triggers pull-based withdrawals.",
    cannot: "Cannot: Display payout complete before provider/chain confirmation",
  },
  {
    icon: <ScaleIcon />,
    consoleType: "RESTRICTED CONSOLE",
    title: "Independent Arbiter",
    desc: "Accepts assigned disputes, declares conflicts, inspects the frozen evidence snapshot, writes reason codes, and signs EIP-712 rulings.",
    cannot: "Cannot: Execute payouts or hold settlement-signing keys",
  },
  {
    icon: <LockIcon2 />,
    consoleType: "RESTRICTED CONSOLE",
    title: "Settlement Signer",
    desc: "Independently verifies arbiter identity, evidence snapshot hash, allocation math, and finality before authorizing payout.",
    cannot: "Cannot: Modify the merits or award split of a ruling",
  },
  {
    icon: <ShieldIcon />,
    consoleType: "OPERATIONS CONSOLE",
    title: "Platform Super Admin",
    desc: "Monitors multi-tenant health, payment providers, AI accuracy, webhooks, and append-only audit logs across organizations.",
    cannot: "Cannot: Silently edit rulings or authorize settlements alone",
  },
];

export function RoleConsolesSection() {
  return (
    <section className="lp-section lp-section-light" id="roles">
      <div className="lp-section-label">ROLE-BASED SURFACES &amp; TRUST BOUNDARIES</div>
      <h2 className="lp-section-heading" style={{ maxWidth: 580 }}>
        Six dedicated workspaces with strict separation of duties.
      </h2>
      <p className="lp-section-desc">
        All surfaces share one tenant-isolated backend and server-enforced RBAC—ensuring every role sees what it needs and can never cross custody boundaries.
      </p>

      <div className="lp-roles-grid">
        {roles.map((role) => (
          <div key={role.title} className="lp-role-card">
            <div className="lp-role-icon">{role.icon}</div>
            <div className="lp-role-console-type">{role.consoleType}</div>
            <div className="lp-role-title">{role.title}</div>
            <p className="lp-role-desc">{role.desc}</p>
            <div className="lp-role-cannot">{role.cannot}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
