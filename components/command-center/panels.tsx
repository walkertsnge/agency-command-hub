import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { describeActivity } from "@/components/clients/timeline";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import type { PlanState, TodayItem } from "@/lib/command-center";
import { formatEur, formatInt } from "@/lib/format";
import { isOverdue } from "@/lib/pipeline";
import { PLAN_DAYS } from "@/lib/plan";

/**
 * A titled band of the Command Center below the hero. Its panels slide up as the band scrolls
 * into view (CSS scroll-driven animation; browsers without it get the on-load reveal instead).
 */
export function Band({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const id = `band-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="scroll-band mt-10 first:mt-0 sm:mt-14">
      <header className="band-head mb-4 flex items-center gap-4">
        <h2 id={id} className="text-[22px] font-medium text-ink">
          {title}
        </h2>
        <span aria-hidden className="band-rule h-px flex-1 bg-line-hi" />
        {note ? <span className="tabular text-[12px] text-ink-dim">{note}</span> : null}
      </header>
      <div className="grid gap-4 xl:grid-cols-12">{children}</div>
    </section>
  );
}

/** A panel that resolves in on load: slides 8px, unmasks top to bottom behind a 1px scan line. */
export function RevealPanel({ i = 0, title, meta, id, className, children }: { i?: number; title: string; meta?: ReactNode; id?: string; className?: string; children: ReactNode }) {
  const hid = `${id ?? title.toLowerCase().replace(/\W+/g, "-")}-h`;
  return (
    <section id={id} tabIndex={id ? -1 : undefined} aria-labelledby={hid} style={{ "--i": i } as CSSProperties} className={cn("panel panel-interactive reveal p-5", className)}>
      <header className="mb-4 flex items-baseline gap-3">
        <h2 id={hid} className="shrink-0 text-[15px] font-medium text-ink">
          {title}
        </h2>
        {meta ? <span className="tabular ml-auto text-right text-[12px] text-ink-dim">{meta}</span> : null}
      </header>
      {children}
    </section>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

const madrid = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-IE", { timeZone: "Europe/Madrid", ...opts });

function gateTarget(metric: string, target: number) {
  return metric === "collected_cents" || metric === "mrr_cents" ? formatEur(target) : metric === "manual" ? "Tick when done" : formatInt(target);
}

/** The 90 days as one bar: phases, gates (diamonds), today. Then the current gate's criteria. */
export function PlanTracker({ plan, activeClients, i }: { plan: PlanState; activeClients: number; i: number }) {
  if (!plan.set) {
    return (
      <RevealPanel i={i} title="90-day plan" className="col-span-full xl:col-span-8">
        <EmptyState title="Plan start date not set" action={<Link href="/settings" className="text-amber hover:underline">Set Day 1 in Settings</Link>}>
          The tracker counts days, phases and gate deadlines from the start date.
        </EmptyState>
      </RevealPanel>
    );
  }
  const { day, phases, current } = plan;
  const phase = current == null ? null : phases[current];
  const gateIn = phase ? phase.end_day - day : null;
  const today = Math.min(Math.max(day, 1), PLAN_DAYS);

  return (
    <RevealPanel
      i={i}
      title="90-day plan"
      className="col-span-full xl:col-span-8"
      meta={phase ? `gate ${current! + 1} on day ${phase.end_day} · ${gateIn} day${gateIn === 1 ? "" : "s"} left` : day < 1 ? `starts in ${1 - day} days` : "plan complete"}
    >
      <div className="relative mt-6 mb-10 h-3" role="img" aria-label={`Day ${day} of ${PLAN_DAYS}${phase ? `, ${phase.name}` : ""}`}>
        {phases.map((p, k) => {
          const state = day > p.end_day ? "done" : k === current ? "current" : "future";
          const left = ((p.start_day - 1) / PLAN_DAYS) * 100;
          const width = ((p.end_day - p.start_day + 1) / PLAN_DAYS) * 100;
          return (
            <div key={p.key} className="absolute inset-y-0" style={{ left: `${left}%`, width: `calc(${width}% - 3px)` }}>
              <span className="absolute -top-6 left-0 truncate text-[12px] text-ink-dim" style={{ maxWidth: "100%" }}>
                {p.name} <span className="tabular text-ink-faint">{p.start_day}–{p.end_day}</span>
              </span>
              <div className={cn("relative h-full rounded-pill border", state === "done" ? "border-gold bg-gold" : state === "current" ? "hatch-amber border-amber/40" : "border-line-hi")}>
                {state === "current" ? <span className="plan-fill absolute inset-y-0 left-0 bg-amber/40" style={{ width: `${plan.progress * 100}%` }} /> : null}
              </div>
              <span
                aria-hidden
                title={`Gate ${k + 1}`}
                className={cn("absolute top-1/2 -right-[9px] size-3 -translate-y-1/2 rotate-45 border bg-bg", state === "done" ? "border-amber bg-amber" : "border-ink-dim")}
              />
            </div>
          );
        })}
        <span aria-hidden className="absolute -top-1 -bottom-5 w-px bg-ink" style={{ left: `${(today / PLAN_DAYS) * 100}%` }}>
          <span className="tabular absolute top-full left-1.5 -translate-y-full text-[12px] font-semibold whitespace-nowrap text-ink">day {day}</span>
        </span>
      </div>

      {phase ? (
        <>
          <p className="mb-3 text-[14px] text-ink-dim">{phase.focus}</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {phase.gate.map((g) => {
              const value = g.metric === "active_clients" ? activeClients : null;
              return (
                <li key={g.key} className="border-t border-line pt-3">
                  <p className="text-[14px] text-ink">{g.label}</p>
                  <p className="tabular mt-1 text-[12px] text-ink-dim">
                    {value == null ? "No data yet" : `${formatInt(value)} / ${gateTarget(g.metric, g.target)}`}
                  </p>
                  <div className="mt-2 h-1 bg-line">
                    {value != null ? <div className="plan-fill h-full bg-amber" style={{ width: `${Math.min(100, (value / g.target) * 100)}%` }} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {gateIn != null && gateIn <= 3 ? <p className="mt-4 text-[13px] text-warn">Gate deadline in {gateIn} days. If criteria are unmet, extend the phase rather than starting the next.</p> : null}
        </>
      ) : null}
    </RevealPanel>
  );
}

export function NextSteps({ steps, i }: { steps: TodayItem[]; i: number }) {
  return (
    <RevealPanel i={i} title="Next steps" meta={steps.length ? `${steps.length} most urgent` : undefined} className="col-span-full xl:col-span-7">
      {steps.length === 0 ? (
        <EmptyState title="Nothing due">Next actions set on clients in the pipeline appear here, most urgent first.</EmptyState>
      ) : (
        <ol className="flex flex-col">
          {steps.map((s) => {
            const overdue = isOverdue(s.due);
            return (
              <li key={s.slug} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                <Link href={`/clients/${s.slug}`} className="min-w-0 rounded-xs">
                  <span className="block truncate text-[14px] text-ink transition-colors group-hover:text-amber">{s.action}</span>
                  <span className="block truncate text-[12px] text-ink-dim">{s.name}</span>
                </Link>
                <span className="flex items-center gap-2">
                  <span className={cn("tabular text-[12px] whitespace-nowrap", overdue ? "text-danger" : "text-ink-dim")}>
                    {s.due ? madrid(s.due, { weekday: "short", day: "numeric", month: "short" }) : "No date"}
                    {overdue ? <span className="sr-only"> (overdue)</span> : null}
                  </span>
                  {s.holder ? (
                    <span title={s.holder} className="tabular grid size-5 place-items-center border border-line-hi text-[10px] text-ink-dim">
                      {initials(s.holder)}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </RevealPanel>
  );
}

type ActivityRow = { id: string; kind: string; payload: unknown; actor: string | null; at: string; clientName: string | null };

export function ActivityFeed({ items, names, i }: { items: ActivityRow[]; names: Record<string, string>; i: number }) {
  return (
    <RevealPanel i={i} title="Recent activity" className="col-span-full xl:col-span-5">
      {items.length === 0 ? (
        <EmptyState title="No activity yet">Stage moves, touches, notes and files appear here as they happen.</EmptyState>
      ) : (
        <ol className="flex flex-col">
          {items.map((a) => (
            <li key={a.id} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 border-t border-line py-2.5 first:border-t-0">
              <time dateTime={a.at} className="tabular pt-0.5 text-[12px] text-ink-dim">
                {madrid(a.at, { day: "numeric", month: "short" })}
              </time>
              <p className="min-w-0 text-[13px] break-words text-ink">
                {a.clientName ? <span className="text-ink-dim">{a.clientName} · </span> : null}
                {describeActivity(a.kind, a.payload)}
                {a.actor ? <span className="text-ink-dim"> · {names[a.actor] ?? "Someone"}</span> : null}
              </p>
            </li>
          ))}
        </ol>
      )}
    </RevealPanel>
  );
}
