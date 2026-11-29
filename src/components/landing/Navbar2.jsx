import React, { useState } from "react";
import "./Navbar2.css";

const navLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Freelancers", href: "#for-freelancers" },
  { label: "For Clients", href: "#for-clients" },
  { label: "Trust & Security", href: "#trust-center" },
  { label: "Pricing", href: "#pricing" },
];

function scrollTo(href) {
  const el = document.querySelector(href);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

export function Navbar2({ onLaunchDemo }) {
  const [open, setOpen] = useState(false);

  const handleLink = (href) => {
    setOpen(false);
    scrollTo(href);
  };

  return (
    <>
      <nav className="ms-nav">
        {/* Logo */}
        <a
          href="#"
          className="ms-nav-logo"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <div className="ms-nav-logo-mark">M</div>
          <span className="ms-nav-logo-text">Milestone</span>
        </a>

        {/* Desktop links */}
        <div className="ms-nav-links">
          {navLinks.map((l) => (
            <button
              key={l.label}
              className="ms-nav-link"
              onClick={() => scrollTo(l.href)}
            >
              {l.label}
            </button>
          ))}
        </div>

        {/* Desktop actions */}
        <div className="ms-nav-actions">
          <button className="ms-nav-login" onClick={onLaunchDemo}>
            Log in
          </button>
          <button className="ms-nav-cta" onClick={onLaunchDemo}>
            Get Started
          </button>
        </div>

        {/* Hamburger */}
        <button
          className="ms-nav-hamburger"
          aria-label="Toggle menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </nav>

      {/* Mobile menu */}
      <div className={`ms-nav-mobile ${open ? "open" : ""}`}>
        {navLinks.map((l) => (
          <button
            key={l.label}
            className="ms-nav-link"
            onClick={() => handleLink(l.href)}
          >
            {l.label}
          </button>
        ))}
        <div className="ms-nav-mobile-actions">
          <button className="ms-nav-login" onClick={() => { setOpen(false); onLaunchDemo(); }}>
            Log in
          </button>
          <button className="ms-nav-cta" onClick={() => { setOpen(false); onLaunchDemo(); }}>
            Get Started
          </button>
        </div>
      </div>
    </>
  );
}
