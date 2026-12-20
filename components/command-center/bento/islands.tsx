"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { describeActivity } from "@/components/clients/timeline";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/clients/actions";
import { cn } from "@/lib/cn";
import { completeNextAction, setDailyGoalDone } from "@/lib/command-center-actions";
import type { OutreachMetric } from "@/lib/command-center";
import { formatInt } from "@/lib/format";
import type { TodayItem } from "@/lib/next-steps";
import { markReportSent, setEditDone } from "@/lib/retainer-actions";
import { activityStore, useActivityRows, type LiveActivity } from "../use-activity";
import { EnginePanel } from "./panel";

const FINISH: Record<"action" | "edit" | "report", (id: string) => Promise<ActionResult>> = {
  action: completeNextAction,
  edit: (id) => setEditDone(id, true),
  report: markReportSent,
};
const stepButton =
  "inline-flex h-8 shrink-0 items-center rounded-sm border border-glass-edge-hi px-2.5 text-[12px] text-ink-dim transition-colors duration-(--dur-hover) hover:border-amber/50 hover:bg-amber-soft hover:text-ink disabled:opacity-50 pointer-coarse:h-11";

/** Next steps: one click finishes a step. A step that needs more than that (write the report) links to the work. */
export function StepButton({ step: t }: { step: TodayItem }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  if (!t.oneClick || t.kind === "deposit")
    return (
      <Link href={t.href} aria-label={`Open: ${t.name}, ${t.action}`} className={stepButton}>
        Open
      </Link>
    );
  const finish = FINISH[t.kind];
  const label = pending ? "Saving" : t.kind === "report" ? "Sent" : "Done";
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`${label}: ${t.name}, ${t.action}`}
      onClick={() =>
        start(async () => {
          const res = await finish(t.refId).catch(() => ({ ok: false as const, error: "Could not mark it done. Are you signed in?" }));
          if (!res.ok) toast({ tone: "danger", title: res.error });
        })
      }
      className={stepButton}
    >
      {label}
    </button>
  );
}

/** Today: the signed-in partner's goals for today, ticked in place. */
export function GoalCheck({ id, text, done }: { id: string; text: string; done: boolean }) {
  const [checked, setChecked] = useState(done);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-[14px] text-ink pointer-coarse:min-h-11">
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setChecked(next);
          start(async () => {
            const res = await setDailyGoalDone(id, next).catch(() => ({ ok: false as const, error: "Could not save the goal. Are you signed in?" }));
            if (!res.ok) {
              setChecked(!next);
              toast({ tone: "danger", title: res.error });
            }
          });
        }}
        className="size-4 accent-[var(--amber)]"
      />
      <span className={cn(checked && "text-ink-dim line-through")}>{text}</span>
    </label>
  );
}

/** Outreach: this week against target, for the team or one partner (A9). */
export function OutreachBody({ metrics }: { metrics: OutreachMetric[] }) {
  const partners = [...new Map(metrics.flatMap((m) => m.byUser.map((u) => [u.userId, u.name] as const))).entries()];
  const [who, setWho] = useState<string | null>(null);
  // First names, unless two partners share one.
  const firsts = partners.map(([, n]) => n.split(" ")[0]);
  const firstNames = new Set(partners.filter(([, n]) => firsts.filter((f) => f === n.split(" ")[0]).length === 1).map(([, n]) => n));
  const rows = metrics.map((m) => {
    if (!who) return { ...m };
    const u = m.byUser.find((b) => b.userId === who);
    return { ...m, actual: u?.actual ?? 0, target: u?.target ?? 0 };
  });
  const doors = rows.find((r) => r.metric === "doors");
  return (
    <>
      {partners.length > 1 ? (
        <div role="group" aria-label="Show outreach for" className="-mt-1 mb-3 flex flex-wrap gap-1">
          {[[null, "Team"] as const, ...partners].map(([id, name]) => (
            <button
              key={id ?? "team"}
              type="button"
              aria-pressed={who === id}
              onClick={() => setWho(id)}
              className="h-7 rounded-pill border border-glass-edge px-2.5 text-[12px] text-ink-dim transition-colors hover:text-ink aria-pressed:border-amber aria-pressed:bg-amber-soft aria-pressed:text-ink pointer-coarse:h-11"
            >
              {firstNames.has(name) ? name.split(" ")[0] : name}
            </button>
          ))}
        </div>
      ) : null}
      <p className="label">Doors this week</p>
      <p className="tabular mt-1 text-hero leading-none font-medium text-ink" title="Source: goals_weekly, this week (Monday, Madrid)">
        {doors ? formatInt(doors.actual) : "No data yet"}
        {doors?.target ? <span className="ml-2 text-[14px] text-ink-dim">/ {formatInt(doors.target)}</span> : null}
      </p>
      <ul className="mt-auto flex flex-col gap-2.5 pt-4">
        {rows
          .filter((r) => r.metric !== "doors")
          .map((r) => {
            const scale = Math.max(r.actual, r.target, 1);
            return (
              <li key={r.metric} title={`${r.label}: ${r.actual} of ${r.target} this week · Source: goals_weekly`}>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-ink-dim">{r.label}</span>
                  <span className="tabular text-ink">
                    {formatInt(r.actual)}
                    <span className="text-ink-faint"> / {formatInt(r.target)}</span>
                  </span>
                </div>
                <div className="relative mt-1 h-1 rounded-pill bg-line">
                  <div className="plan-fill h-full rounded-pill bg-amber" style={{ width: `${(r.actual / scale) * 100}%` }} />
                  {r.target ? <span aria-hidden className="absolute -top-1 -bottom-1 w-px bg-ink" style={{ left: `${(r.target / scale) * 100}%` }} /> : null}
                </div>
              </li>
            );
          })}
      </ul>
    </>
  );
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IE", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The activity ticker: the last 8 rows, newest first; a new one slides in from the left. Hidden when empty. */
export function ActivityTicker({ activity: initial, i = 7 }: { activity: LiveActivity[]; i?: number }) {
  activityStore.seed(initial);
  const rows = useActivityRows();
  const [first] = useState(() => new Set(rows.map((r) => r.id)));
  if (!rows.length) return null;
  return (
    <EnginePanel dataset="activity" title="Activity" i={i} strip>
      <ol aria-label="Latest activity" className="flex min-w-0 flex-1 items-center gap-6 overflow-hidden mask-r-from-85% whitespace-nowrap">
        {rows.map((r) => (
          <li key={r.id} className={cn("flex items-baseline gap-2 text-[13px]", !first.has(r.id) && "ticker-in")}>
            <time dateTime={r.at} className="tabular text-[12px] text-ink-faint">
              {time(r.at)}
            </time>
            {r.clientName ? <span className="text-ink">{r.clientName}</span> : null}
            <span className="max-w-[28ch] truncate text-ink-dim">{describeActivity(r.kind, r.payload)}</span>
          </li>
        ))}
      </ol>
    </EnginePanel>
  );
}
