"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";

const navLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Freelancers", href: "#for-freelancers" },
  { label: "For Clients", href: "#for-clients" },
  { label: "Trust & Security", href: "#trust-center" },
  { label: "Pricing", href: "#pricing" },
];

export function MilestoneLogo({ light = false }: { light?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-tight ${
        light ? "text-slate-50" : "text-gray-900"
      }`}
    >
      <span
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
          light ? "bg-white text-gray-900" : "bg-gray-900 text-white"
        }`}
        aria-hidden="true"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
          <path
            d="M5.5 12.5l4.2 4.2 8.8-8.8"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>Milestone</span>
    </span>
  );
}

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed left-0 right-0 top-4 z-50 px-4">
      <nav
        className={`mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 rounded-full border border-white/30 px-5 backdrop-blur-md transition-shadow duration-200 sm:px-6 ${
          scrolled
            ? "bg-white/85 shadow-lg"
            : "bg-white/75 shadow-md"
        }`}
        aria-label="Main navigation"
      >
        <a
          href="#top"
          className="shrink-0"
          onClick={() => setMenuOpen(false)}
        >
          <MilestoneLogo />
        </a>

        <div className="hidden items-center gap-7 lg:flex">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="whitespace-nowrap text-[13px] font-medium text-gray-600 transition-colors hover:text-gray-900"
            >
              {item.label}
            </a>
          ))}
        </div>

        <div className="hidden shrink-0 items-center gap-4 lg:flex">
          <Link
            href="/login"
            className="text-[13px] font-medium text-gray-700 transition-colors hover:text-gray-900"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-[#2563eb] px-4 py-1.5 text-[13px] font-medium text-white transition-all hover:bg-blue-700 hover:shadow-sm"
          >
            Get Started
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 lg:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className="flex h-3 w-4.5 flex-col justify-between">
            <span
              className={`block h-[1.75px] w-full rounded bg-gray-900 transition-transform ${
                menuOpen ? "translate-y-[5px] rotate-45" : ""
              }`}
            />
            <span
              className={`block h-[1.75px] w-full rounded bg-gray-900 transition-opacity ${
                menuOpen ? "opacity-0" : ""
              }`}
            />
            <span
              className={`block h-[1.75px] w-full rounded bg-gray-900 transition-transform ${
                menuOpen ? "-translate-y-[5px] -rotate-45" : ""
              }`}
            />
          </span>
        </button>
      </nav>

      {menuOpen && (
        <div className="mx-auto mt-2 max-w-5xl rounded-2xl border border-white/30 bg-white/95 px-6 pb-6 pt-4 shadow-lg backdrop-blur-md lg:hidden">
          <div className="mb-4 flex flex-col gap-1">
            {navLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-2 py-2.5 text-[14.5px] font-medium text-gray-800 hover:bg-gray-100"
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="w-full rounded-full border border-gray-200 px-4 py-2 text-center text-[13.5px] font-medium text-gray-800 hover:bg-gray-50"
            >
              Log in
            </Link>
            <Link
              href="/register"
              onClick={() => setMenuOpen(false)}
              className="w-full rounded-full bg-[#2563eb] px-4 py-2 text-center text-[13.5px] font-medium text-white hover:bg-blue-700"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
