import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatFigure } from "@/components/ui/stat-figure";

export const metadata: Metadata = { title: "Command Center" };

// Figures are wired to real rollups in M5. Until then every one says "No data yet" (principle 5).
export default function CommandCenter() {
  return (
    <>
      <PageHeader eyebrow="Operations" title="Command Center" />
      <section aria-label="Key figures" className="grid grid-cols-1 gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <StatFigure label="MRR" value={null} format="eur" source="subscriptions (active retainers), from M4" className="border-0" />
        <StatFigure label="Collected this month" value={null} format="eur" source="payments, from M4" className="border-0" />
        <StatFigure label="Active clients" value={null} source="clients in Won, Building or Live, from M2" className="border-0" />
        <StatFigure label="Tax reserve" value={null} format="eur" source="payments × (21% IVA + 20% IRPF) − reserve_transfers, from M4" className="border-0" />
      </section>
      <div className="mt-8 grid gap-8 xl:grid-cols-[2fr_1fr]">
        <section aria-labelledby="next-steps-h">
          <h2 id="next-steps-h" className="mb-3 text-lg">Next steps</h2>
          <EmptyState title="Nothing due">Follow-ups, edit requests and unpaid deposits will appear here once clients are in the pipeline.</EmptyState>
        </section>
        <section id="alerts" aria-labelledby="alerts-h" tabIndex={-1}>
          <h2 id="alerts-h" className="mb-3 text-lg">Alerts</h2>
          <EmptyState title="No alerts">The alerts engine starts in M5.</EmptyState>
        </section>
      </div>
    </>
  );
}
