import React from "react";
import Link from "next/link";

const stages = [
  {
    label: "Before work",
    text: "Clear agreements before work begins.",
  },
  {
    label: "During work",
    text: "Evidence-backed work submissions.",
  },
  {
    label: "If it goes wrong",
    text: "Fair dispute review for both parties.",
  },
];

export default function Hero() {
  return (
    <div id="top">
      {/* pt-24 pushes content below the fixed floating navbar (h-14 at top-4 ≈ 72px) */}
      <section className="bg-white px-4 pb-6 pt-24 sm:px-6 sm:pb-8">
        <div className="relative mx-auto flex min-h-[460px] max-w-[1220px] flex-col justify-between overflow-hidden rounded-[18px] px-6 pb-6 pt-0 sm:min-h-[540px] sm:px-11 sm:pb-11 sm:pt-0 lg:px-12 lg:pb-12 lg:pt-0">
          <video
            src="/hero-bg.mp4"
            autoPlay
            muted
            loop
            playsInline
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-black/35"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-1 flex-col justify-between gap-10">
            {/* Upper-right paragraph and right-aligned display heading matching PDF */}
            <div className="flex flex-col items-end gap-3 pt-[50px]">
              <p className="w-full max-w-[864px] self-end text-right font-['Inter',var(--font-geist-sans),sans-serif] text-[18px] font-semibold leading-[30px] text-white lg:h-[117px] lg:w-[864px]">
                Bring your client. Bring your freelancer. Manage agreements,
                track milestones, verify deliverables and handle disagreements
                through one transparent platform.
              </p>

              <h1 className="flex w-full max-w-[864px] flex-col justify-center self-end text-right font-['Inter',var(--font-geist-sans),sans-serif] text-[30px] font-medium leading-[46px] tracking-[0.9px] text-white sm:text-[42px] lg:h-[165px] lg:w-[864px] lg:text-[46px]">
                <span>Good work deserves fair payment.</span>
                <span>Every agreement deserves protection.</span>
              </h1>
            </div>

            {/* Bottom-left CTA buttons matching PDF */}
            <div className="flex flex-wrap items-center gap-3 pt-4">
              <Link
                href="/register"
                className="rounded-full bg-[#2563eb] px-5.5 py-2.5 text-[13.5px] font-medium text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md"
              >
                Get Started
              </Link>
              <a
                href="#how-it-works"
                className="rounded-full border border-black/10 bg-white/90 px-5.5 py-2.5 text-[13.5px] font-medium text-gray-900 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white"
              >
                See How It Works
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Before work / During work / If it goes wrong */}
      <section
        className="border-b border-[#e5e3dc] bg-[#f5f4f0] px-4 py-8 sm:px-6"
        aria-label="Project lifecycle stages"
      >
        <div className="mx-auto max-w-[1120px]">
          {stages.map((stage, idx) => (
            <div
              key={stage.label}
              className={`grid grid-cols-1 items-center gap-1 py-3.5 sm:grid-cols-[170px_1fr] sm:gap-6 ${
                idx < stages.length - 1 ? "border-b border-[#e5e3dc]" : ""
              }`}
            >
              <span className="font-mono text-[11.5px] tracking-wide text-gray-500">
                {stage.label}
              </span>
              <span className="text-[14.5px] font-medium text-gray-900">
                {stage.text}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
