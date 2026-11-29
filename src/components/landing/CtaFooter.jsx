import React from "react";

const LockIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 16 16">
    <rect x="2" y="7" width="12" height="8" rx="2"/>
    <path d="M5 7V5a3 3 0 0 1 6 0v2"/>
  </svg>
);

const ExtLinkIcon = () => (
  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 16 16">
    <path d="M7 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9"/><path d="M13 3h-4m4 0v4m0-4L7 9"/>
  </svg>
);

const CONTRACT_ADDR = "0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59";

const footerLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "Dispute Tiers", href: "#disputes" },
  { label: "Role Consoles", href: "#roles" },
  { label: "Architecture", href: "#architecture" },
  {
    label: "Sepolia Etherscan",
    href: `https://sepolia.etherscan.io/address/${CONTRACT_ADDR}`,
    external: true,
  },
];

export function CtaFooter({ onLaunchDemo }) {
  const scrollTo = (href) => {
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      {/* CTA */}
      <section className="lp-cta-section">
        <div className="lp-cta-box">
          <div className="lp-cta-left">
            <h2 className="lp-cta-heading">Ready to lock your next agency milestone?</h2>
            <p className="lp-cta-desc">
              Launch the interactive Admin, Client, and Freelancer consoles or inspect MilestoneEscrow.sol live on Ethereum Sepolia.
            </p>
          </div>
          <div className="lp-cta-actions">
            <button className="lp-btn-cta-primary" onClick={onLaunchDemo}>
              Launch Interactive Demo
            </button>
            <a
              href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDR}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn-cta-secondary"
            >
              Read Implementation Spec
              <ExtLinkIcon />
            </a>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div style={{ background: "#0b1121", padding: "0 64px" }}>
        <div style={{ borderTop: "1px dashed rgba(37,99,235,0.3)", margin: 0 }} />
      </div>

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-footer-main">
          {/* Brand */}
          <div className="lp-footer-brand">
            <div className="lp-footer-brand-row">
              <div className="lp-footer-brand-icon"><LockIcon /></div>
              <span className="lp-footer-brand-name">MilestoneLock</span>
            </div>
            <div className="lp-footer-tagline">
              Built at DEV&lt;/&gt;NEXUS by Team Dark Matter · Blockchain &amp; Cybersecurity Track
            </div>
          </div>

          {/* Nav */}
          <nav className="lp-footer-nav">
            {footerLinks.map((link) =>
              link.external ? (
                <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              ) : (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={(e) => { e.preventDefault(); scrollTo(link.href); }}
                >
                  {link.label}
                </a>
              )
            )}
          </nav>
        </div>

        {/* Disclaimer */}
        <div className="lp-footer-disclaimer">
          Hackathon MVP · Ethereum Sepolia testnet only (not audited for mainnet). Production fiat custody is handled exclusively by licensed payment partners, never by MilestoneLock.
        </div>
      </footer>
    </>
  );
}
