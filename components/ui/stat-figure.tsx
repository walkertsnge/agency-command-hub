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
  footer?: ReactNode;
  className?: string;
};

/** Monumental figure: mono, tabular numerals, with its source one hover or focus away. */
export function StatFigure({ label, value, format = "int", previous, source, size = "hero", footer, className }: StatFigureProps) {
  const sourceId = useId();
  const delta = value == null ? null : formatDeltaPct(value, previous);

  return (
    <figure
      tabIndex={0}
      aria-describedby={sourceId}
      className={cn("panel panel-interactive group flex flex-col gap-3 p-5 outline-offset-[-1px]", className)}
    >
      <figcaption className="label">{label}</figcaption>
      {value == null ? (
        <p className="tabular text-[15px] text-ink-dim">No data yet</p>
      ) : (
        <p className={cn("tabular leading-none tracking-tight text-ink", size === "hero" ? "text-hero font-semibold" : "text-[32px] font-semibold")}>
          <CountUp value={value} format={format} />
        </p>
      )}
      <div className="flex min-h-5 items-center justify-between gap-3 text-[12px] text-ink-dim">
        <span className="tabular">{delta ? `${delta} vs last week` : value == null ? "" : "No comparison yet"}</span>
        {footer}
      </div>
      <p
        id={sourceId}
        role="tooltip"
        className="tabular pointer-events-none absolute top-full left-0 z-10 mt-px w-max max-w-full border border-line-hi bg-surface-2 px-2 py-1 text-[11px] text-ink-dim opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus:opacity-100"
      >
        Source: {source}
      </p>
    </figure>
  );
}
