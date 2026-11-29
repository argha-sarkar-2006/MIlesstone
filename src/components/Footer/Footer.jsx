import React from "react";
import { MilestoneLogo } from "../Navbar/Navbar";
import "./Footer.css";

const footerColumns = [
  {
    heading: "Product",
    links: [
      { label: "How It Works", href: "#how-it-works" },
      { label: "Features", href: "#solution" },
      { label: "Verification", href: "#verification" },
      { label: "Pricing", href: "#pricing" },
    ],
  },
  {
    heading: "For Users",
    links: [
      { label: "Freelancers", href: "#for-freelancers" },
      { label: "Clients", href: "#for-clients" },
      { label: "Get Started", href: "#get-started" },
    ],
  },
  {
    heading: "Trust",
    links: [
      { label: "Trust Center", href: "#trust-center" },
      { label: "Security", href: "#trust-center" },
      { label: "Payment Process", href: "#payment" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About", href: "#top" },
      { label: "Contact", href: "mailto:support@milestone.work" },
      { label: "Careers", href: "#faq" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Terms", href: "#trust-center" },
      { label: "Privacy", href: "#trust-center" },
      { label: "Refunds", href: "#payment" },
      { label: "Disputes", href: "#disputes" },
      { label: "Accessibility", href: "#trust-center" },
    ],
  },
];

export function Footer() {
  const handleLinkClick = (e, href) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      if (href === "#top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const el = document.querySelector(href);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <footer className="ms-footer">
      <div className="ms-footer-inner">
        <div className="ms-footer-top">
          <div className="ms-footer-brand">
            <MilestoneLogo light />
            <p className="ms-footer-tagline">
              Agreements, evidence and fair review for independent work.
            </p>
            <a
              href="mailto:support@milestone.work"
              className="ms-footer-email"
            >
              support@milestone.work
            </a>
          </div>

          <div className="ms-footer-cols">
            {footerColumns.map((col) => (
              <div key={col.heading} className="ms-footer-col">
                <div className="ms-footer-col__title">{col.heading}</div>
                <ul className="ms-footer-col__list">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="ms-footer-col__link"
                        onClick={(e) => handleLinkClick(e, link.href)}
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="ms-footer-bottom">
          <div className="ms-footer-legal">
            <p>
              © 2025 Milestone Technologies Ltd. Registered company details to be
              published here.
            </p>
            <p>
              Milestone is not a bank or payment institution and does not hold
              customer funds. Payments are processed by a regulated payment
              partner under its own terms.
            </p>
          </div>

          <div className="ms-footer-socials">
            <a
              href="https://www.linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              LinkedIn
            </a>
            <a
              href="https://x.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              X
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
