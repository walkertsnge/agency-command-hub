import { withIva } from "@/lib/money";
import { formatEur, formatEurExact } from "@/lib/format";
import type { LineItem } from "@/lib/proposals/schema";

/** Line items, then ex-IVA, IVA and total. The same block in the editor preview and on the client's page. */
export function PriceSummary({ title, items, netCents, suffix = "", testId }: { title: string; items: LineItem[]; netCents: number; suffix?: string; testId?: string }) {
  const sum = withIva(netCents);
  return (
    <section data-testid={testId}>
      <h3 className="mb-3 text-[17px] text-ink">{title}</h3>
      <dl className="flex flex-col gap-2 text-[15px]">
        {items.map((i, n) => (
          <Row key={n} label={i.label} value={formatEurExact(i.cents)} />
        ))}
        <div className="mt-1 flex flex-col gap-2 border-t border-line-hi pt-3">
          <Row label="Price ex-IVA" value={formatEurExact(sum.netCents)} dim />
          <Row label="IVA 21%" value={formatEurExact(sum.ivaCents)} dim />
          <div className="flex items-baseline justify-between gap-4">
            <dt className="font-medium text-ink">Total</dt>
            <dd className="tabular text-[24px] leading-tight font-medium text-gold">
              {formatEur(sum.totalCents)}
              {suffix ? <span className="text-[14px] text-ink-dim">{suffix}</span> : null}
            </dd>
          </div>
        </div>
      </dl>
    </section>
  );
}

function Row({ label, value, dim = false }: { label: string; value: string; dim?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={dim ? "text-ink-dim" : "min-w-0 break-words text-ink"}>{label}</dt>
      <dd className={dim ? "tabular shrink-0 text-ink-dim" : "tabular shrink-0 text-ink"}>{value}</dd>
    </div>
  );
}
