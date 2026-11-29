import React from "react";
import Link from "next/link";

export default function CTA() {
  return (
    <section
      id="get-started"
      className="border-b border-[#24262c] bg-[#141518] px-4 py-18 text-white sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[680px] text-center">
        <h2 className="mb-4 text-[30px] font-normal leading-[1.15] tracking-[-0.025em] text-white sm:text-[42px]">
          Start your next project with clarity.
        </h2>
        <p className="mx-auto mb-8 max-w-[520px] text-[15px] leading-relaxed text-zinc-400">
          Whether you&apos;re hiring someone or delivering the work, build a
          transparent working relationship from day one.
        </p>

        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/register"
            className="rounded-full bg-blue-600 px-6 py-3 text-[14px] font-medium text-white transition-all hover:-translate-y-0.5 hover:bg-blue-700"
          >
            Create Your Workspace
          </Link>
          <a
            href="#how-it-works"
            className="rounded-full border border-zinc-700 px-6 py-3 text-[14px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-white/5"
          >
            Explore How It Works
          </a>
        </div>
      </div>
    </section>
  );
}
