import React from "react";

const professions = [
  "Software developers",
  "UI/UX designers",
  "Graphic designers",
  "Video editors",
  "Content writers",
  "SEO & marketers",
  "3D & CAD artists",
  "AI/ML developers",
];

const layers = [
  {
    code: "L1",
    name: "Authenticity",
    question: "Is there evidence that the claimed work was submitted?",
    detail: "Files, commits, exports and links, each timestamped on upload.",
  },
  {
    code: "L2",
    name: "Completeness",
    question: "Are the agreed deliverables included?",
    detail: "Each deliverable in the agreement is matched to something submitted.",
  },
  {
    code: "L3",
    name: "Requirements",
    question: "Do the deliverables satisfy measurable acceptance criteria?",
    detail: "Word count, resolution, page load, file format — whatever was agreed.",
  },
];

export default function Verification() {
  return (
    <section
      id="verification"
      className="border-b border-[#e5e4df] bg-[#f6f5f2] px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto grid max-w-[1120px] grid-cols-1 items-start gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-14">
        <div>
          <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            Different professions.
            <br />
            One consistent verification process.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            It isn&apos;t only for software. Any work that can be described in
            an agreement can be checked against it.
          </p>

          <div className="my-7 flex flex-wrap gap-2">
            {professions.map((role) => (
              <span
                key={role}
                className="rounded-md border border-[#dcd9d0] bg-[#eae8e2] px-3 py-1.5 text-[12px] font-medium text-zinc-700"
              >
                {role}
              </span>
            ))}
          </div>

          <a
            href="#payment"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            Explore Work Verification <span aria-hidden="true">→</span>
          </a>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#e2dfd8] bg-white shadow-sm">
          <div className="border-b border-[#eceae4] px-6 py-4 font-mono text-[12px] text-gray-500">
            Every submission passes through three layers, in order
          </div>

          <div className="divide-y divide-[#eceae4]">
            {layers.map((layer) => (
              <div
                key={layer.code}
                className="grid grid-cols-1 gap-2 px-6 py-5.5 sm:grid-cols-[44px_130px_1fr] sm:gap-4"
              >
                <div className="pt-0.5 font-mono text-[12px] font-semibold text-gray-500">
                  {layer.code}
                </div>
                <div className="text-[15px] font-semibold text-gray-900">
                  {layer.name}
                </div>
                <div>
                  <p className="mb-1.5 text-[14px] font-medium leading-snug text-gray-800">
                    {layer.question}
                  </p>
                  <p className="text-[13px] leading-relaxed text-gray-500">
                    {layer.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2.5 border-t border-[#eceae4] bg-[#faf9f7] px-6 py-4 text-[12.5px] leading-relaxed text-gray-500">
            <span
              className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-gray-400 text-[10px] font-semibold"
              aria-hidden="true"
            >
              i
            </span>
            <span>
              Automated checks help verify requirements. They do not guarantee
              subjective quality or replace human judgment.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
