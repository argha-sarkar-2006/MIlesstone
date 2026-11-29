import React, { useState, useEffect } from "react";
import "./Navbar.css";

const navLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Freelancers", href: "#for-freelancers" },
  { label: "For Clients", href: "#for-clients" },
  { label: "Trust & Security", href: "#trust-center" },
  { label: "Pricing", href: "#pricing" },
];

function scrollToSection(href) {
  const el = document.querySelector(href);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export function MilestoneLogo({ light = false }) {
  return (
    <span className={`ms-logo ${light ? "ms-logo--light" : ""}`}>
      <span className="ms-logo__mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M8.5 12.2l2.3 2.3 4.7-4.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="ms-logo__text">Milestone</span>
    </span>
  );
}

export function Navbar({ onLogin, onGetStarted }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleNavClick = (e, href) => {
    e.preventDefault();
    setMenuOpen(false);
    scrollToSection(href);
  };

  return (
    <header className={`ms-navbar-wrap ${scrolled ? "is-scrolled" : ""}`}>
      <nav className="ms-navbar" aria-label="Main navigation">
        <a
          href="#top"
          className="ms-navbar__brand"
          onClick={(e) => {
            e.preventDefault();
            setMenuOpen(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <MilestoneLogo />
        </a>

        <div className="ms-navbar__links">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="ms-navbar__link"
              onClick={(e) => handleNavClick(e, item.href)}
            >
              {item.label}
            </a>
          ))}
        </div>

        <div className="ms-navbar__actions">
          <button type="button" className="ms-btn-ghost" onClick={onLogin}>
            Log in
          </button>
          <button type="button" className="ms-btn-primary" onClick={onGetStarted}>
            Get Started
          </button>
        </div>

        <button
          type="button"
          className="ms-navbar__toggle"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className={`ms-hamburger ${menuOpen ? "is-open" : ""}`}>
            <span />
            <span />
            <span />
          </span>
        </button>
      </nav>

      {menuOpen && (
        <div className="ms-mobile-drawer">
          <div className="ms-mobile-drawer__links">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="ms-mobile-drawer__link"
                onClick={(e) => handleNavClick(e, item.href)}
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="ms-mobile-drawer__actions">
            <button
              type="button"
              className="ms-btn-ghost ms-btn-full"
              onClick={() => {
                setMenuOpen(false);
                onLogin();
              }}
            >
              Log in
            </button>
            <button
              type="button"
              className="ms-btn-primary ms-btn-full"
              onClick={() => {
                setMenuOpen(false);
                onGetStarted();
              }}
            >
              Get Started
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
