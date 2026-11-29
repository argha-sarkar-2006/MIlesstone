import React from "react";
import Link from "next/link";

const freelancerPoints = [
  "Document the original project scope.",
  "Record approved scope changes.",
  "Submit work with timestamps and evidence.",
  "Track client reviews and revision requests.",
  "Access a defined dispute process.",
  "See payment status and relevant transaction references.",
];

const clientPoints = [
  "Define measurable deliverables.",
  "Set milestones and deadlines.",
  "Review submitted files and evidence.",
  "Request revisions against agreed criteria.",
  "Track project progress.",
  "Raise disputes with supporting information.",
];

export default function UserBenefits() {
  return (
    <section
      id="for-freelancers"
      className="border-b border-gray-200 bg-white px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 max-w-[620px]">
          <h2 className="mb-3.5 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            Same rules. Read from either side.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            <span className="text-amber-700">
              Neither side gets a stronger version of the platform.
            </span>{" "}
            You each see the same agreement, the same evidence and the same
            history.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <article className="flex flex-col rounded-xl border border-gray-200 bg-white p-6 sm:p-8">
            <span className="mb-3 font-mono text-[11px] text-gray-500">
              For freelancers
            </span>
            <h3 className="mb-5 text-[20px] font-medium leading-snug tracking-tight text-gray-900">
              Focus on your work. Keep your agreements clear.
            </h3>
            <ul className="flex-1 divide-y divide-gray-200 border-t border-gray-200">
              {freelancerPoints.map((point) => (
                <li
                  key={point}
                  className="py-3 text-[14px] leading-relaxed text-zinc-700"
                >
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-gray-200 pt-4 text-[12.5px] leading-relaxed text-gray-500">
              You shouldn&apos;t have to rely entirely on verbal promises to
              prove what you agreed to deliver.
            </p>
          </article>

          <article
            id="for-clients"
            className="flex flex-col rounded-xl border border-gray-200 bg-white p-6 sm:p-8"
          >
            <span className="mb-3 font-mono text-[11px] text-gray-500">
              For clients
            </span>
            <h3 className="mb-5 text-[20px] font-medium leading-snug tracking-tight text-gray-900">
              Know what you&apos;re paying for before approving the work.
            </h3>
            <ul className="flex-1 divide-y divide-gray-200 border-t border-gray-200">
              {clientPoints.map((point) => (
                <li
                  key={point}
                  className="py-3 text-[14px] leading-relaxed text-zinc-700"
                >
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-gray-200 pt-4 text-[12.5px] leading-relaxed text-gray-500">
              You should have a clear understanding of what you&apos;re
              receiving before approving a milestone.
            </p>
          </article>
        </div>

        <div className="mt-8">
          <div className="mb-3 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="rounded-full bg-[#2563eb] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-blue-700"
            >
              Protect My Work
            </Link>
            <Link
              href="/register"
              className="rounded-full border border-gray-200 bg-stone-100 px-5 py-2.5 text-[13px] font-medium text-gray-900 transition-colors hover:border-gray-300 hover:bg-stone-200/70"
            >
              Protect My Project
            </Link>
          </div>
          <p className="text-[12px] text-gray-500">
            Both lead to the same sign-up. You choose your role once you&apos;re in.
          </p>
        </div>
      </div>
    </section>
  );
}
