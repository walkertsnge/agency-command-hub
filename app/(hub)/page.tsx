import type { Metadata } from "next";

export const metadata: Metadata = { title: "Command Center" };

// Placeholder until M5. Principle 5: no sample numbers, ever.
const FIGURES = ["MRR", "Collected this month", "Active clients", "Tax reserve"] as const;

export default function CommandCenter() {
  return (
    <>
      <h1 className="text-3xl">Command Center</h1>
      <div className="mt-8 grid grid-cols-1 border-t border-l border-line sm:grid-cols-2 xl:grid-cols-4">
        {FIGURES.map((label) => (
          <section key={label} className="border-r border-b border-line bg-surface p-5">
            <h2 className="font-sans text-[12px] text-ink-dim">{label}</h2>
            <p className="tabular mt-3 text-ink-faint">No data yet</p>
          </section>
        ))}
      </div>
    </>
  );
}
