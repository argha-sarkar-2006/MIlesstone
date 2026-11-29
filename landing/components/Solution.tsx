import React from "react";

const stages = [
  {
    num: "01",
    title: "Agreements",
    desc: "Define scope, deliverables, deadlines and responsibilities.",
    tag: "sets the criteria",
  },
  {
    num: "02",
    title: "Milestones",
    desc: "Break projects into manageable stages with clear completion conditions.",
    tag: "stages the work",
  },
  {
    num: "03",
    title: "Work verification",
    desc: "Collect deliverables and supporting evidence against agreed requirements.",
    tag: "proves delivery",
  },
  {
    num: "04",
    title: "Payment coordination",
    desc: "Connect milestone payments to an appropriate regulated payment partner.",
    tag: "tracks settlement",
  },
  {
    num: "05",
    title: "Fair dispute resolution",
    desc: "Give both parties an evidence-based process for resolving disagreements.",
    tag: "reviews the record",
  },
];

export default function Solution() {
  return (
    <section
      id="solution"
      className="border-b border-gray-200 bg-white px-4 py-16 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-12 max-w-[650px]">
          <h2 className="mb-4 text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-gray-900 sm:text-[38px]">
            One workspace. Both sides. The same record.
          </h2>
          <p className="text-[15.5px] leading-relaxed text-zinc-600">
            Not a marketplace and not a bank. A shared place where what you
            agreed, what was delivered and what happened next are linked — so
            each step can be checked against the one before it.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {stages.map((item) => (
            <article
              key={item.num}
              className="flex flex-col justify-between gap-6 rounded-xl border border-[#e6e4de] bg-[#f7f7f5] p-5 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
            >
              <div>
                <span className="mb-3.5 inline-block font-mono text-[11.5px] text-gray-500">
                  {item.num}
                </span>
                <h3 className="mb-2.5 text-[16px] font-semibold leading-snug text-gray-900">
                  {item.title}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-zinc-600">
                  {item.desc}
                </p>
              </div>
              <div className="border-t border-gray-200 pt-3 font-mono text-[11.5px] text-blue-600">
                <span aria-hidden="true">→</span> {item.tag}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
