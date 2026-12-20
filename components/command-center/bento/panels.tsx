import Link from "next/link";
import { QuickAddButton } from "@/components/clients/quick-add";
import { EmptyState } from "@/components/ui/empty-state";
import { STATUS_GLYPH } from "@/components/ui/status-pill";
import { cn } from "@/lib/cn";
import type { BuildRow, CommandCenterData, GateCheck, HealthRow, OutreachMetric, PipelineStage, PlanState, Revenue } from "@/lib/command-center";
import { RankBadge, RankBar } from "@/components/rank/badge";
import { formatEur, formatInt } from "@/lib/format";
import { clientsToGo, rankName } from "@/lib/ranks";
import type { ReactNode } from "react";
import { DoneButton, GoalCheck, OutreachBody } from "./islands";
import { ClientRow, EnginePanel } from "./panel";

/*
 * The bento (A9): glass panels and the activity ticker, each a lens on one dataset of the engine. Every
 * figure comes from rows and carries its source in a title; with no rows a panel says so instead of guessing.
 */

const HOUR = 3_600_000;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IE", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
  });
const ago = (iso: string, now: number) => {
  const h = (now - Date.parse(iso)) / HOUR;
  return h < 1 ? "just now" : h < 24 ? `${Math.floor(h)} h ago` : `${Math.floor(h / 24)} d ago`;
};
const hoursText = (h: number) => (h >= 0 ? `${Math.max(1, Math.round(h))} h left` : `${Math.max(1, Math.round(-h))} h over`);

function gateValueText(g: GateCheck) {
  if (g.value == null) return "No data yet";
  const money = g.metric.endsWith("_cents");
  return `${money ? formatEur(g.value) : formatInt(g.value)} of ${money ? formatEur(g.target) : formatInt(g.target)}`;
}

// ---------------------------------------------------------------------------
// Mission strip (plan)
// ---------------------------------------------------------------------------
/** The 90-day plan is a guideline: one quiet line here, the whole tracker on the Goals page. */
export function MissionStrip({ plan, gates, i = 0 }: { plan: PlanState; gates: GateCheck[]; i?: number }) {
  if (!plan.set) {
    return (
      <EnginePanel dataset="plan" title="90-day plan" i={i}>
        <p className="text-[14px] text-ink-dim">
          <Link href="/settings/plan" className="rounded-xs text-amber hover:underline">
            Set the plan start date
          </Link>{" "}
          to use the 90-day plan as a guideline. Your rank does not depend on it.
        </p>
      </EnginePanel>
    );
  }
  const { day, days, phases, current } = plan;
  const phase = current == null ? null : phases[current];
  const gateIn = phase ? phase.end_day - day : null;
  const today = Math.min(Math.max(day, 1), days);
  return (
    <EnginePanel
      dataset="plan"
      title="90-day plan"
      i={i}
      meta={phase ? `Phase ${current! + 1}, ${phase.name}` : day < 1 ? `Starts in ${1 - day} days` : "Every gate met"}
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="tabular text-[22px] leading-none font-medium text-ink" title={`Source: plan start date ${plan.startDate}`}>
          {day < 1 ? "Day 0" : `Day ${Math.min(day, days)}`} <span className="text-[13px] text-ink-dim">of {days}</span>
        </p>
        <div
          className="relative h-2.5 min-w-[200px] flex-1"
          role="img"
          aria-label={`Day ${today} of ${days}${phase ? `, phase ${current! + 1} of ${phases.length}` : ""}`}
        >
          {phases.map((p, k) => {
            const state = k === current ? "current" : (current == null ? day > p.end_day : k < current) ? "done" : "future";
            const left = ((p.start_day - 1) / days) * 100;
            const width = ((p.end_day - p.start_day + 1) / days) * 100;
            return (
              <div
                key={p.key}
                title={`${p.name}: days ${p.start_day} to ${p.end_day} (${state === "done" ? "done" : state === "current" ? "current" : "ahead"})`}
                className={cn(
                  "absolute inset-y-0 rounded-pill border",
                  state === "done" ? "border-gold bg-gold" : state === "current" ? "hatch-amber overflow-hidden border-amber/40" : "border-line-hi",
                )}
                style={{ left: `${left}%`, width: `calc(${width}% - 4px)` }}
              >
                {state === "current" ? <span className="plan-fill absolute inset-y-0 left-0 bg-amber/45" style={{ width: `${plan.progress * 100}%` }} /> : null}
              </div>
            );
          })}
          <span aria-hidden className="absolute -inset-y-1.5 w-px bg-ink" style={{ left: `${(today / days) * 100}%` }} />
        </div>
        {gates.length ? (
          <ul aria-label={`Gate ${current! + 1} criteria`} className="flex flex-wrap gap-1.5">
            {gates.map((g) => (
              <li
                key={g.key}
                title={`${g.label}: ${gateValueText(g)} · Source: ${g.source}`}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-pill border px-2.5 text-[12px]",
                  g.met ? "border-gold/50 text-ink" : "border-line-hi text-ink-dim",
                )}
              >
                <span aria-hidden className={g.met ? "text-gold" : undefined}>
                  {g.met ? "✓" : "○"}
                </span>
                {g.label}
                <span className="sr-only">{g.met ? ", met" : g.met === false ? ", not met" : ", no data yet"}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {gateIn != null ? (
          <p className="tabular text-[13px] text-ink-dim">
            {gateIn < 0 ? `Gate ${current! + 1} was due ${-gateIn} day${gateIn === -1 ? "" : "s"} ago` : gateIn === 0 ? `Gate ${current! + 1} today` : `${gateIn} day${gateIn === 1 ? "" : "s"} to gate ${current! + 1}`}
          </p>
        ) : null}
      </div>
      <p className="mt-3 text-[13px] text-ink-dim">
        {gateIn != null && gateIn <= 3 && gates.some((g) => !g.met) ? `${gates.filter((g) => !g.met).length} of ${gates.length} criteria still open. ` : null}
        <Link href="/goals#plan" className="rounded-xs text-amber hover:underline">
          {gateIn != null && gateIn < 0 ? "Extend the phase?" : "Open the plan"}
        </Link>
      </p>
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Revenue
// ---------------------------------------------------------------------------
function Sparkline({ points }: { points: number[] }) {
  const max = Math.max(...points, 1);
  const d = points.map((p, k) => `${(k / (points.length - 1)) * 100},${30 - (p / max) * 28}`).join(" ");
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-8 w-full"
      role="img"
      aria-label={`MRR by week: ${points.map((p) => formatEur(p)).join(", ")}`}
    >
      <polyline points={d} fill="none" stroke="var(--gold)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** "+€149 vs last week". Nothing when there is no earlier figure to compare with. */
export function VsLastWeek({ now, then, money = false, className }: { now: number | null; then: number | null; money?: boolean; className?: string }) {
  if (now == null || then == null) return null;
  const d = now - then;
  const text = money ? formatEur(Math.abs(d)) : formatInt(Math.abs(d));
  return (
    <span className={cn("tabular text-[12px] text-ink-dim", className)} title="Change over the last 7 days">
      {d === 0 ? "No change vs last week" : `${d > 0 ? "+" : "−"}${text} vs last week`}
    </span>
  );
}

export function RevenuePanel({ revenue: r, i = 1 }: { revenue: Revenue; i?: number }) {
  const { current, next, progress, toGoCents } = r.rank;
  const more = clientsToGo(toGoCents, r.coreMonthlyCents);
  const total = r.collectedToDate ? r.collectedToDate.buildCents + r.collectedToDate.retainerCents : null;
  const rows: { k: string; v: ReactNode; then: ReactNode; source: string }[] = [
    {
      k: "Collected this month",
      v: r.collected ? `${formatEur(r.collected.buildCents)} build · ${formatEur(r.collected.retainerCents)} retainer` : "No data yet",
      then: null,
      source: "Source: payments this month",
    },
    {
      k: "Collected to date",
      v: r.collectedToDate ? `${formatEur(r.collectedToDate.buildCents)} build · ${formatEur(r.collectedToDate.retainerCents)} retainer` : "No data yet",
      then: <VsLastWeek now={total} then={r.lastWeek.collectedCents} money />,
      source: "Source: payments, all time",
    },
    { k: "Active clients", v: formatInt(r.activeClients), then: <VsLastWeek now={r.activeClients} then={r.lastWeek.activeClients} />, source: "Source: clients in Won, Building or Live" },
    {
      k: "Open pipeline",
      v: formatEur(r.pipelineCents),
      then: <VsLastWeek now={r.pipelineCents} then={r.lastWeek.pipelineCents} money />,
      source: "Source: clients at sit-down or proposal, their package's build price",
    },
    {
      k: "Tax reserve",
      v: r.reserveCents == null ? "No data yet" : `${formatEur(r.reserveCents)} to set aside`,
      then: <VsLastWeek now={r.reserveCents} then={r.lastWeek.reserveCents} money />,
      source: "Source: payments × (21% IVA + 20% IRPF) minus transfers to the reserve. A guide, not tax advice.",
    },
  ];
  return (
    <EnginePanel dataset="revenue" title="Revenue" i={i} meta={rankName(current)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="label">MRR</p>
          {r.mrrCents == null ? (
            <p className="tabular mt-1 text-[22px] font-medium text-ink-dim" title="Source: subscriptions">
              No data yet
            </p>
          ) : (
            <>
              <p className="tabular mt-1 text-hero leading-none font-medium text-gold" title="Source: active subscriptions">
                {formatEur(r.mrrCents)}
              </p>
              <VsLastWeek now={r.mrrCents} then={r.lastWeek.mrrCents} money className="mt-1.5 block" />
            </>
          )}
        </div>
        {next ?? current ? <RankBadge position={(current ?? next)!.position} size={72} dimmed={!current} className="-mt-3" /> : null}
      </div>
      {next ? (
        <div className="mt-3" title="Source: subscriptions against the rank ladder">
          <RankBar progress={progress} label={`Progress to ${rankName(next)}`} />
          <p className="tabular mt-1.5 text-[13px] text-ink-dim">
            <span className="text-ink">{formatEur(toGoCents)}</span> a month to {rankName(next)}
            {more ? `: ${more} more Core client${more === 1 ? "" : "s"}` : ""}
          </p>
        </div>
      ) : null}
      {r.mrrByWeek.length >= 2 ? (
        <div className="mt-3">
          <Sparkline points={r.mrrByWeek} />
        </div>
      ) : null}
      <dl className="mt-auto border-t border-line pt-2 text-[13px]">
        {rows.map((x) => (
          <div key={x.k} title={x.source} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1">
            <dt className="text-ink-dim">{x.k}</dt>
            <dd className="tabular text-right text-ink">
              {x.v}
              {x.then ? <span className="block">{x.then}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      {r.reserveCents != null ? <p className="mt-1 text-right text-[12px] text-ink-faint">Guide, not tax advice</p> : null}
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------
export function TodayPanel({ today, now, i = 2 }: { today: CommandCenterData["today"]; now: number; i?: number }) {
  const empty = today.items.length === 0 && today.goals.length === 0 && today.editSla.length === 0;
  return (
    <EnginePanel dataset="today" title="Today" i={i} meta={today.all.length ? `${today.all.length} open` : undefined}>
      {empty ? (
        <EmptyState compact title="Clear. Go walk doors." action={<QuickAddButton size="sm" />}>
          Next actions due on clients, your goals for today and edit requests near their 48-hour promise land here.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {today.goals.length ? (
            <ul aria-label="Your goals today" className="flex flex-col">
              {today.goals.map((g) => (
                <li key={g.id}>
                  <GoalCheck id={g.id} text={g.text} done={g.done} />
                </li>
              ))}
            </ul>
          ) : null}
          {today.editSla.length ? (
            <ul aria-label="Edit requests near their deadline" className="flex flex-col gap-1.5">
              {today.editSla.map((e) => (
                <li key={e.id} className={cn("flex items-baseline gap-2 text-[13px]", e.hoursLeft < 0 ? "text-danger" : "text-warn")}>
                  <span aria-hidden>{e.hoursLeft < 0 ? STATUS_GLYPH.danger : STATUS_GLYPH.warn}</span>
                  <Link href={`/clients/${e.slug}/retainer`} className="truncate rounded-xs text-ink hover:underline">
                    {e.name}: {e.request}
                  </Link>
                  <span
                    className="tabular ml-auto shrink-0"
                    title={`48-hour promise ends ${new Date(e.dueAt).toLocaleString("en-IE", { timeZone: "Europe/Madrid" })}`}
                  >
                    {hoursText((Date.parse(e.dueAt) - now) / HOUR)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {today.items.length ? (
            <ol aria-label="Most urgent next actions" className="flex flex-col divide-y divide-line">
              {today.items.map((t) => (
                <ClientRow key={t.id} clientId={t.id} className="flex items-center gap-3 py-2 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <Link href={`/clients/${t.slug}`} className="block truncate rounded-xs text-[14px] text-ink hover:underline">
                      {t.name}
                    </Link>
                    <p className="truncate text-[13px] text-ink-dim">{t.action}</p>
                  </div>
                  {t.dueState ? (
                    <span className={cn("tabular shrink-0 text-[12px]", t.dueState === "overdue" ? "text-danger" : "text-warn")}>
                      <span aria-hidden>{t.dueState === "overdue" ? STATUS_GLYPH.danger : STATUS_GLYPH.warn} </span>
                      {t.dueState}
                    </span>
                  ) : t.due ? (
                    <span className="tabular shrink-0 text-[12px] text-ink-dim">{shortDate(t.due)}</span>
                  ) : null}
                  {t.holder ? (
                    <span
                      title={`Held by ${t.holder}`}
                      className="tabular grid size-7 shrink-0 place-items-center rounded-pill border border-line-hi text-[11px] text-ink-dim"
                    >
                      {initials(t.holder)}
                    </span>
                  ) : null}
                  <DoneButton clientId={t.id} label={`${t.name}, ${t.action}`} />
                </ClientRow>
              ))}
            </ol>
          ) : null}
        </div>
      )}
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------
export function PipelinePanel({ stages, i = 3 }: { stages: PipelineStage[]; i?: number }) {
  const total = stages.reduce((n, s) => n + s.count, 0);
  const open = stages.filter((s) => s.stage === "sitdown_booked" || s.stage === "proposal_sent").reduce((n, s) => n + s.valueCents, 0);
  const max = Math.max(1, ...stages.map((s) => s.count));
  // Cards at or past each stage: the share that reached the next one is the conversion between them.
  const reached = stages.map((_, k) => stages.slice(k).reduce((n, s) => n + s.count, 0));
  return (
    <EnginePanel dataset="pipeline" title="Pipeline" i={i}>
      {total === 0 ? (
        <EmptyState compact title="No leads yet" action={<QuickAddButton size="sm" />}>
          Each lead you add becomes a node on the engine&apos;s outer shell.
        </EmptyState>
      ) : (
        <>
          <p className="label">Open value</p>
          <p className="tabular mt-1 text-[22px] leading-none font-medium text-gold" title="Source: sit-down and proposal clients, their package's build price">
            {formatEur(open)}
          </p>
          <ol aria-label="Clients by stage" className="mt-4 flex flex-col gap-1">
            {stages.map((s, k) => {
              const conv = k < stages.length - 1 && reached[k] > 0 ? Math.round((reached[k + 1] / reached[k]) * 100) : null;
              return (
                <li
                  key={s.stage}
                  title={`${s.label}: ${s.count}${s.stale ? `, ${s.stale} over 10 days` : ""}${conv != null ? ` · ${conv}% of cards here or later reached ${stages[k + 1].label}` : ""} · Source: clients`}
                >
                  <div className="flex items-center gap-2 text-[12px]">
                    <span className="w-[104px] shrink-0 truncate text-ink-dim">{s.label}</span>
                    <span className="h-1.5 flex-1 rounded-pill bg-line">
                      <span className="plan-fill block h-full rounded-pill bg-amber/70" style={{ width: `${(s.count / max) * 100}%` }} />
                    </span>
                    <span className="tabular w-5 shrink-0 text-right text-ink">{s.count}</span>
                    {s.stale ? (
                      <span className="tabular shrink-0 text-warn">
                        <span aria-hidden>{STATUS_GLYPH.warn}</span>
                        <span className="sr-only"> {s.stale} stale</span>
                      </span>
                    ) : (
                      <span aria-hidden className="w-[9px] shrink-0" />
                    )}
                  </div>
                  {conv != null ? <p className="tabular pl-[112px] text-[10.5px] leading-tight text-ink-faint">↓ {conv}%</p> : null}
                </li>
              );
            })}
          </ol>
          {stages.some((s) => s.stale) ? (
            <p className="mt-auto pt-2 text-[12px] text-warn">
              <span aria-hidden>{STATUS_GLYPH.warn} </span>Stale: cards over 10 days in a stage
            </p>
          ) : null}
        </>
      )}
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Outreach
// ---------------------------------------------------------------------------
export function OutreachPanel({ outreach, i = 4 }: { outreach: OutreachMetric[] | null; i?: number }) {
  return (
    <EnginePanel dataset="outreach" title="Outreach" i={i} meta="This week">
      {outreach ? (
        <OutreachBody metrics={outreach} />
      ) : (
        <EmptyState
          compact
          title="Nothing logged this week"
          action={
            <Link href="/goals" className="rounded-xs text-[14px] text-amber hover:underline">
              Log your first doors in Goals
            </Link>
          }
        >
          Doors, demo sites, conversations, sit-downs and deals against the week&apos;s targets.
        </EmptyState>
      )}
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------
const DEPOSIT = {
  paid: { glyph: STATUS_GLYPH.ok, word: "paid", tone: "text-ok" },
  requested: { glyph: STATUS_GLYPH.warn, word: "requested", tone: "text-warn" },
  none: { glyph: STATUS_GLYPH.danger, word: "unpaid", tone: "text-danger" },
} as const;

export function BuildsPanel({ builds, i = 5 }: { builds: BuildRow[]; i?: number }) {
  return (
    <EnginePanel dataset="builds" title="Builds" i={i} meta={builds.length ? `${builds.length} in build` : undefined}>
      {builds.length === 0 ? (
        <EmptyState compact title="No builds yet">
          The first Won client appears here.
        </EmptyState>
      ) : (
        <ol aria-label="Builds, unpaid deposits first, then least progress" className="flex flex-col divide-y divide-line">
          {builds.map((b) => {
            const dep = DEPOSIT[b.deposit] ?? DEPOSIT.none;
            return (
              <ClientRow key={b.id} clientId={b.id} className="flex flex-col gap-1.5 py-2.5 first:pt-0">
                <div className="flex items-baseline gap-2">
                  <Link href={`/clients/${b.slug}`} className="min-w-0 truncate rounded-xs text-[14px] text-ink hover:underline">
                    {b.name}
                  </Link>
                  <span className={cn("ml-auto shrink-0 text-[12px]", dep.tone)} title="Source: deposit status on the client">
                    <span aria-hidden>{dep.glyph} </span>
                    {dep.word}
                  </span>
                </div>
                {b.stages ? (
                  <div className="flex items-center gap-2" title={`Checklist ${Math.round((b.checklistPct ?? 0) * 100)}% · Source: checklist items`}>
                    <div aria-hidden className="flex flex-1 gap-0.5">
                      {b.stages.map((f, k) => (
                        <span key={k} className="h-1.5 flex-1 overflow-hidden rounded-[2px] bg-line">
                          <span className="block h-full bg-amber" style={{ width: `${f * 100}%` }} />
                        </span>
                      ))}
                    </div>
                    <span className="tabular w-9 shrink-0 text-right text-[12px] text-ink">{Math.round((b.checklistPct ?? 0) * 100)}%</span>
                  </div>
                ) : (
                  <p className="text-[12px] text-ink-dim">No checklist yet</p>
                )}
              </ClientRow>
            );
          })}
        </ol>
      )}
    </EnginePanel>
  );
}

// ---------------------------------------------------------------------------
// Client health
// ---------------------------------------------------------------------------
function healthState(h: HealthRow, now: number): "ok" | "warn" | "danger" {
  const down = h.uptimeStatus === "down" || h.lastDeployStatus === "failure";
  if (down || h.alerts.some((a) => a.severity === "critical") || h.edits.some((e) => Date.parse(e.dueAt) < now)) return "danger";
  if (h.alerts.some((a) => a.severity === "warn") || (h.uptimePct != null && h.uptimePct < 99) || h.edits.some((e) => Date.parse(e.dueAt) - now < 12 * HOUR))
    return "warn";
  return "ok";
}

export function HealthPanel({ health, now, i = 6 }: { health: HealthRow[]; now: number; i?: number }) {
  const states = health.map((h) => healthState(h, now));
  const warn = states.filter((s) => s === "warn").length;
  const danger = states.filter((s) => s === "danger").length;
  return (
    <EnginePanel
      dataset="health"
      title="Client health"
      i={i}
      meta={health.length ? `${health.length} live · ${warn} ${STATUS_GLYPH.warn} · ${danger} ${STATUS_GLYPH.danger}` : undefined}
    >
      {health.length === 0 ? (
        <EmptyState compact title="No live sites yet">
          Uptime, deploys, PageSpeed, edit requests and alerts for every live site.
        </EmptyState>
      ) : (
        <ol aria-label="Live sites" className="flex flex-col divide-y divide-line">
          {health.map((h, k) => {
            const st = states[k];
            const nextEdit = h.edits.map((e) => (Date.parse(e.dueAt) - now) / HOUR).sort((a, b) => a - b)[0];
            return (
              <ClientRow key={h.siteId} clientId={h.clientId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 py-2.5 first:pt-0">
                <Link href={`/clients/${h.slug}`} className="truncate rounded-xs text-[14px] text-ink hover:underline">
                  {h.name}
                </Link>
                <span className={cn("text-right text-[12px]", st === "ok" ? "text-ok" : st === "warn" ? "text-warn" : "text-danger")}>
                  <span aria-hidden>{STATUS_GLYPH[st]} </span>
                  {st === "ok" ? "healthy" : st === "warn" ? "watch" : "act now"}
                </span>
                <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-dim">
                  <span className="flex items-center gap-1.5" title="30-day uptime from the monitor. Day-by-day cells arrive when monitoring keeps history.">
                    <span aria-hidden className="h-1 w-14 rounded-pill bg-line">
                      <span
                        className="block h-full rounded-pill bg-ok"
                        style={{
                          width: `${Math.max(0, Math.min(100, ((h.uptimePct ?? 0) - 95) * 20))}%`,
                        }}
                      />
                    </span>
                    <span className="tabular text-ink">{h.uptimePct == null ? "No data yet" : `${h.uptimePct}%`}</span>
                  </span>
                  <span title="Source: last deploy from the host">
                    Deploy <span className="tabular text-ink">{h.lastDeployAt ? ago(h.lastDeployAt, now) : "No data yet"}</span>
                  </span>
                  <span title="PageSpeed mobile score">
                    PSI <span className="tabular text-ink">{h.pagespeed ?? "No data yet"}</span>
                  </span>
                  {h.edits.length ? (
                    <span
                      className={nextEdit < 0 ? "text-danger" : nextEdit < 12 ? "text-warn" : undefined}
                      title="Open edit requests and the nearest 48-hour deadline"
                    >
                      {h.edits.length} edit{h.edits.length === 1 ? "" : "s"} · <span className="tabular">{hoursText(nextEdit)}</span>
                    </span>
                  ) : null}
                </div>
                {h.alerts.length ? (
                  <p className="col-span-2 truncate text-[12px] text-warn" title={h.alerts.map((a) => a.message).join("\n")}>
                    <span aria-hidden>{h.alerts.some((a) => a.severity === "critical") ? STATUS_GLYPH.danger : STATUS_GLYPH.warn} </span>
                    {h.alerts[0].message}
                    {h.alerts.length > 1 ? ` (+${h.alerts.length - 1})` : ""}
                  </p>
                ) : null}
              </ClientRow>
            );
          })}
        </ol>
      )}
    </EnginePanel>
  );
}

export { AlertsPanel } from "./alerts";
export { ActivityTicker } from "./islands";
