"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatInt } from "@/lib/format";
import { METRICS, type MetricKey } from "@/lib/goals";
import { addToWeek } from "@/lib/goals-actions";

export type WeekRow = { metric: MetricKey; mine: { actual: number; target: number }; others: { name: string; actual: number; target: number }[] };

/** This week's numbers: big +1 buttons for the phone (doors, conversations, sit-downs), smaller ones for the rest. */
export function WeeklyLog({ rows }: { rows: WeekRow[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-3" aria-label="This week's numbers">
      {METRICS.map((m, i) => {
        const row = rows.find((r) => r.metric === m.key);
        return row ? <Metric key={m.key} row={row} label={m.label} one={m.one} big={i < 3} /> : null;
      })}
    </ul>
  );
}

function Metric({ row, label, one, big }: { row: WeekRow; label: string; one: string; big: boolean }) {
  const [mine, setMine] = useState(row.mine.actual);
  const pending = useRef(0);
  const toast = useToast();
  const target = row.mine.target + row.others.reduce((n, o) => n + o.target, 0);
  const total = mine + row.others.reduce((n, o) => n + o.actual, 0);

  // The number moves at once; the server's total is taken over once the last tap is saved.
  async function add(delta: number) {
    if (mine + delta < 0) return;
    setMine((n) => n + delta);
    pending.current++;
    const res = await addToWeek(row.metric, delta).catch(() => ({ ok: false as const, error: "Could not save that. Are you online?" }));
    pending.current--;
    if (!res.ok) {
      setMine((n) => n - delta);
      toast({ tone: "danger", title: res.error });
    } else if (pending.current === 0) setMine(res.data);
  }

  return (
    <li className="panel flex flex-col gap-3 p-4" data-metric={row.metric}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-medium text-ink">{label}</h3>
        <p className="tabular text-[13px] text-ink-dim" title="Source: goals_weekly, both partners this week">
          Team <span className="text-ink">{formatInt(total)}</span> / {formatInt(target)}
        </p>
      </div>
      <div role="progressbar" aria-label={`${label}: team total`} aria-valuemin={0} aria-valuemax={Math.max(target, 1)} aria-valuenow={Math.min(total, Math.max(target, 1))} className="h-1.5 overflow-hidden rounded-pill bg-line-hi">
        <div className="plan-fill h-full rounded-pill bg-amber" style={{ width: `${Math.min(100, (total / Math.max(target, 1)) * 100)}%` }} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <p className="text-[12px] text-ink-dim">
          You
          <span aria-live="polite" className={cn("tabular block leading-none font-medium text-ink", big ? "text-[34px]" : "text-[26px]")}>
            {formatInt(mine)}
          </span>
        </p>
        <ul className="min-w-0 flex-1 text-right text-[12px] text-ink-dim">
          {row.others.map((o) => (
            <li key={o.name} className="truncate">
              {o.name} <span className="tabular text-ink">{formatInt(o.actual)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-auto flex gap-2">
        <button
          type="button"
          onClick={() => add(1)}
          aria-label={`Add one ${one}`}
          className={cn("flex-1 rounded-xs border border-amber bg-amber-soft font-medium text-amber transition-colors hover:bg-amber/25 active:bg-amber/35", big ? "h-16 text-[22px]" : "h-11 text-[16px]")}
        >
          +1
        </button>
        <button
          type="button"
          onClick={() => add(-1)}
          disabled={mine === 0}
          aria-label={`Take one ${one} off`}
          className={cn("w-14 rounded-xs border border-line-hi text-[16px] text-ink-dim transition-colors hover:text-ink disabled:text-ink-faint", big ? "h-16" : "h-11")}
        >
          −1
        </button>
      </div>
    </li>
  );
}
