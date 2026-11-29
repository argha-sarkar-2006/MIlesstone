import React from "react";
import { MilestoneLogo } from "./Navbar";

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

export default function Footer() {
  return (
    <footer className="bg-[#0e0f12] px-4 pb-10 pt-14 text-zinc-400 sm:px-6 sm:pt-16">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid grid-cols-1 gap-10 border-b border-[#22242a] pb-12 lg:grid-cols-[260px_1fr] lg:gap-12">
          <div>
            <MilestoneLogo light />
            <p className="my-3.5 text-[13px] leading-relaxed text-gray-400">
              Agreements, evidence and fair review for independent work.
            </p>
            <a
              href="mailto:support@milestone.work"
              className="text-[13px] text-zinc-200 hover:underline"
            >
              support@milestone.work
            </a>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {footerColumns.map((col) => (
              <div key={col.heading}>
                <div className="mb-3.5 text-[12px] font-semibold text-zinc-500">
                  {col.heading}
                </div>
                <ul className="flex flex-col gap-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="text-[13px] text-zinc-300 transition-colors hover:text-white"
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

        <div className="flex flex-col items-start justify-between gap-6 pt-7 md:flex-row md:items-end">
          <div className="space-y-1.5 text-[11.5px] leading-relaxed text-zinc-500">
            <p>
              © 2026 Milestone Technologies Ltd. Registered company details to be
              published here.
            </p>
            <p>
              Milestone is not a bank or payment institution and does not hold
              customer funds. Payments are processed by a regulated payment
              partner under its own terms.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-4.5 text-[12.5px] text-zinc-400">
            <a
              href="https://www.linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              LinkedIn
            </a>
            <a
              href="https://x.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              X
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white"
            >
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
