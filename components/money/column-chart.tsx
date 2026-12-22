import { cn } from "@/lib/cn";
import { formatEur } from "@/lib/format";

export type ColumnSeries = { key: string; label: string; color: string };
export type ColumnPoint = { key: string; label: string; longLabel: string; values: number[] };

/** Round euro steps (1, 2, 2.5 or 5 × a power of ten) that cover the data, always including zero. */
export function axisTicks(min: number, max: number, count = 3): number[] {
  const span = Math.max(max, 0) - Math.min(min, 0) || 10_000;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const from = Math.floor(Math.min(min, 0) / step);
  const to = Math.ceil(Math.max(max, 0) / step) || 1;
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

/**
 * Euro columns by month on one axis. Hover or focus a month for its exact values; the same numbers
 * are in the table underneath. Columns go below the line when refunds outweigh what came in.
 */
export function ColumnChart({ title, series, points }: { title: string; series: ColumnSeries[]; points: ColumnPoint[] }) {
  const all = points.flatMap((p) => p.values);
  const ticks = axisTicks(Math.min(...all), Math.max(...all));
  const low = ticks[0];
  const range = ticks[ticks.length - 1] - low;
  const at = (v: number) => ((v - low) / range) * 100;

  return (
    <figure>
      {series.length > 1 ? (
        <ul className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-dim">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 rounded-xs" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex gap-4" role="group" aria-label={`${title}, by month`}>
        <div aria-hidden className="relative h-48 w-14 shrink-0">
          {ticks.map((t) => (
            <span key={t} className="tabular absolute right-0 translate-y-1/2 text-[12px] text-ink-dim" style={{ bottom: `${at(t)}%` }}>
              {formatEur(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {ticks.map((t) => (
              <span key={t} aria-hidden className={cn("absolute inset-x-0 h-px", t === 0 ? "bg-line-hi" : "bg-line")} style={{ bottom: `${at(t)}%` }} />
            ))}
            <ul className="absolute inset-0 flex">
              {points.map((p, n) => (
                <li
                  key={p.key}
                  tabIndex={0}
                  aria-label={`${p.longLabel}: ${series.map((s, i) => `${s.label} ${formatEur(p.values[i])}`).join(", ")}`}
                  className="group relative flex h-full flex-1 justify-center gap-2 rounded-xs hover:bg-amber/5 focus-visible:z-10"
                >
                  {p.values.map((v, i) => (
                    <span key={series[i].key} aria-hidden className="relative h-full w-full max-w-6">
                      <span
                        className={cn("absolute inset-x-0 transition-[filter] duration-(--dur-hover) group-hover:brightness-115", v < 0 ? "rounded-b-[4px]" : "rounded-t-[4px]", v !== 0 && series[i].color === "var(--chart-retainer)" && "glow-fill")}
                        style={{ background: series[i].color, bottom: `${at(Math.min(v, 0))}%`, height: `${(Math.abs(v) / range) * 100}%` }}
                      />
                    </span>
                  ))}
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute bottom-full z-20 mb-2 flex w-max flex-col gap-2 rounded-xs border border-glass-edge-hi bg-glass-solid px-4 py-2 text-[14px] opacity-0 transition-opacity duration-(--dur-hover) group-hover:opacity-100 group-focus:opacity-100",
                      n > points.length / 2 ? "right-0" : "left-0",
                    )}
                  >
                    <span className="text-ink-dim">{p.longLabel}</span>
                    {series.map((s, i) => (
                      <span key={s.key} className="flex items-center gap-2">
                        <span className="h-0.5 w-3 rounded-pill" style={{ background: s.color }} />
                        <span className="tabular text-ink">{formatEur(p.values[i])}</span>
                        <span className="text-ink-dim">{s.label}</span>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden className="mt-2 flex">
            {points.map((p) => (
              <span key={p.key} className="flex-1 text-center text-[12px] text-ink-dim">
                {p.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4 text-[14px]">
        <summary className="inline-flex min-h-6 cursor-pointer items-center text-ink-dim hover:text-ink pointer-coarse:min-h-11">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line-hi text-ink-dim">
              <th scope="col" className="py-2 font-medium">
                Month
              </th>
              {series.map((s) => (
                <th key={s.key} scope="col" className="py-2 text-right font-medium">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.key} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 font-normal text-ink">
                  {p.longLabel}
                </th>
                {p.values.map((v, i) => (
                  <td key={series[i].key} className="tabular py-2 text-right text-ink">
                    {formatEur(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
