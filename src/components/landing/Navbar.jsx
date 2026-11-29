import React, { useState } from "react";

const LockIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 16 16">
    <rect x="2" y="7" width="12" height="8" rx="2" />
    <path d="M5 7V5a3 3 0 0 1 6 0v2" />
  </svg>
);

const navLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "Disputes", href: "#disputes" },
  { label: "Roles & Trust", href: "#roles" },
  { label: "Architecture", href: "#architecture" },
  { label: "Smart Contract", href: "https://sepolia.etherscan.io/address/0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59", external: true },
];

export function Navbar({ onLaunchDemo }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNav = (href, external) => {
    setMenuOpen(false);
    if (!external) {
      const el = document.querySelector(href);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <nav className="lp-navbar">
        {/* Logo */}
        <a href="#" className="lp-navbar-logo" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="lp-navbar-logo-icon"><LockIcon /></span>
          <span className="lp-navbar-logo-name">MilestoneLock</span>
        </a>

        {/* Sepolia Badge */}
        <span className="lp-navbar-badge">
          <span className="lp-navbar-badge-dot" />
          Sepolia MVP
        </span>

        {/* Desktop Nav Links */}
        <div className="lp-navbar-links">
          {navLinks.map((link) =>
            link.external ? (
              <a key={link.label} href={link.href} className="lp-navbar-link" target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            ) : (
              <a
                key={link.label}
                href={link.href}
                className="lp-navbar-link"
                onClick={(e) => { e.preventDefault(); handleNav(link.href, false); }}
              >
                {link.label}
              </a>
            )
          )}
        </div>

        {/* Desktop Actions */}
        <div className="lp-navbar-actions">
          <a
            href="https://sepolia.etherscan.io/address/0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59"
            target="_blank"
            rel="noopener noreferrer"
            className="lp-btn-view-contract"
          >
            View Contract
          </a>
          <button className="lp-btn-launch-demo" onClick={onLaunchDemo}>
            Launch Demo
          </button>
        </div>

        {/* Hamburger */}
        <button className="lp-navbar-hamburger" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle menu">
          <span />
          <span />
          <span />
        </button>
      </nav>

      {/* Mobile Menu */}
      <div className={`lp-navbar-mobile-menu ${menuOpen ? "open" : ""}`}>
        {navLinks.map((link) =>
          link.external ? (
            <a key={link.label} href={link.href} className="lp-navbar-link" target="_blank" rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>
              {link.label}
            </a>
          ) : (
            <a
              key={link.label}
              href={link.href}
              className="lp-navbar-link"
              onClick={(e) => { e.preventDefault(); handleNav(link.href, false); }}
            >
              {link.label}
            </a>
          )
        )}
        <div className="lp-navbar-mobile-actions">
          <a
            href="https://sepolia.etherscan.io/address/0xb68B276D9bCCa40BFb7045Ba520dB2651CC9AD59"
            target="_blank"
            rel="noopener noreferrer"
            className="lp-btn-view-contract"
            onClick={() => setMenuOpen(false)}
          >
            View Contract
          </a>
          <button className="lp-btn-launch-demo" onClick={() => { setMenuOpen(false); onLaunchDemo(); }}>
            Launch Demo
          </button>
        </div>
      </div>
    </>
  );
}
