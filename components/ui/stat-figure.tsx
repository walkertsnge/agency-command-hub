import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDeltaPct } from "@/lib/format";
import { CountUp, type CountFormat } from "./count-up";

type Format = CountFormat;

export type StatFigureProps = {
  label: string;
  /** Integer (cents for "eur"). null means there is no data: shown as "No data yet", never a sample. */
  value: number | null;
  format?: Format;
  /** Same metric last week, for the change line. */
  previous?: number | null;
  /** Where the number comes from (a table, view or integration). Shown on hover and focus. */
  source: string;
  size?: "hero" | "md";
  /** A line of context instead of the week-on-week change. */
  note?: string;
  footer?: ReactNode;
  className?: string;
};

/** Monumental figure: mono, tabular numerals, with its source one hover or focus away. */
export function StatFigure({ label, value, format = "int", previous, source, size = "hero", note, footer, className }: StatFigureProps) {
  const sourceId = useId();
  const delta = value == null ? null : formatDeltaPct(value, previous);

  return (
    <figure
      tabIndex={0}
      aria-describedby={sourceId}
      className={cn("panel panel-interactive group flex flex-col gap-3 p-5 hover:z-20 focus:z-20", className)}
    >
      <figcaption className="label">{label}</figcaption>
      {value == null ? (
        <p className="tabular text-[15px] text-ink-dim">No data yet</p>
      ) : (
        <p className={cn("tabular leading-none tracking-tight", format === "eur" ? "text-gold" : "text-ink", size === "hero" ? "text-hero font-medium" : "text-[32px] font-medium")}>
          <CountUp value={value} format={format} />
        </p>
      )}
      <div className="flex min-h-5 items-center justify-between gap-3 text-[12px] text-ink-dim">
        <span className={note ? undefined : "tabular"}>{note ?? (delta ? `${delta} vs last week` : value == null ? "" : "No comparison yet")}</span>
        {footer}
      </div>
      <p
        id={sourceId}
        role="tooltip"
        className="tabular pointer-events-none absolute top-full left-0 z-10 mt-1.5 w-max max-w-full rounded-xs border border-glass-edge-hi bg-glass-solid px-2.5 py-1.5 text-[11px] text-ink-dim opacity-0 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.9)] transition-opacity duration-(--dur-hover) group-hover:opacity-100 group-focus:opacity-100"
      >
        Source: {source}
      </p>
    </figure>
  );
}
