import Link from "next/link";
import type { ReactNode } from "react";
import { describeActivity } from "@/components/clients/timeline";
import { STATUS_GLYPH } from "@/components/ui/status-pill";
import { cn } from "@/lib/cn";
import type { CommandCenterData } from "@/lib/command-center";
import { formatEur, formatInt } from "@/lib/format";
import { rankName } from "@/lib/ranks";
import type { DatasetKey } from "../engine-store";
import { AlertItem } from "./alerts";
import { DoneButton } from "./islands";

/*
 * The focus sheet's content (A10): the full detail behind each panel, from the same rows. Server-rendered and
 * handed to the focus layer, so opening a panel never waits on a request.
 */

const HOUR = 3_600_000;
const when = (iso: string) => new Date(iso).toLocaleString("en-IE", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h3 className="label mb-2">{title}</h3>
      {children}
    </section>
  );
}

function Row({ k, v, source, className }: { k: ReactNode; v: ReactNode; source?: string; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1 text-[14px]", className)} title={source ? `Source: ${source}` : undefined}>
      <dt className="text-ink-dim">{k}</dt>
      <dd className="tabular text-right text-ink">{v}</dd>
    </div>
  );
}

const none = <span className="text-ink-dim">No data yet</span>;

export function focusDetails(cc: CommandCenterData): Record<DatasetKey, ReactNode> {
  const { plan, revenue: r, today, pipeline, outreach, builds, health, activity, gateChecks, names, now, alerts, rankHistory } = cc;
  const reached = pipeline.map((_, k) => pipeline.slice(k).reduce((n, s) => n + s.count, 0));

  return {
    alerts: alerts.length ? (
      <ul aria-label="All open alerts" className="-mt-2 flex flex-col">
        {alerts.map((a) => (
          <AlertItem key={a.id} alert={a} />
        ))}
      </ul>
    ) : (
      <p className="text-[14px] text-ink-dim">All clear.</p>
    ),

    plan: plan.set ? (
      <div className="flex flex-col gap-4">
        <dl>
          <Row k="Day" v={`${Math.max(0, Math.min(plan.day, plan.days))} of ${plan.days}`} source={`plan start date ${plan.startDate}`} />
          <Row k="Started" v={plan.startDate} />
        </dl>
        {plan.phases.map((p, k) => {
          const state = k === plan.current ? "current" : (plan.current == null ? plan.day > p.end_day : k < plan.current) ? "done" : "ahead";
          return (
            <Section key={p.key} title={`Phase ${k + 1} · days ${p.start_day}–${p.end_day} · ${state}`}>
              <p className="text-[15px] text-ink">{p.name}</p>
              {p.focus ? <p className="mt-1 text-[14px] text-ink-dim">{p.focus}</p> : null}
              <ul className="mt-2 flex flex-col gap-1">
                {p.gate.map((g) => {
                  const check = k === plan.current ? gateChecks.find((c) => c.key === g.key) : undefined;
                  return (
                    <li key={g.key} className="flex items-baseline gap-2 text-[14px]" title={check ? `Source: ${check.source}` : undefined}>
                      <span aria-hidden className={check?.met ? "text-gold" : "text-ink-dim"}>
                        {check?.met ? "✓" : "○"}
                      </span>
                      <span className={check?.met ? "text-ink" : "text-ink-dim"}>{g.label}</span>
                      {check ? (
                        <span className="tabular ml-auto text-[13px] text-ink-dim">
                          {check.value == null ? "No data yet" : g.metric.endsWith("_cents") ? `${formatEur(check.value)} / ${formatEur(g.target)}` : `${formatInt(check.value)} / ${formatInt(g.target)}`}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Section>
          );
        })}
      </div>
    ) : (
      <p className="text-[14px] text-ink-dim">
        <Link href="/settings/plan" className="rounded-xs text-amber hover:underline">
          Set the plan start date
        </Link>{" "}
        to start the 90 days.
      </p>
    ),

    revenue: (
      <div className="flex flex-col gap-4">
        <dl>
          <Row k="MRR" v={r.mrrCents == null ? none : <span className="text-gold">{formatEur(r.mrrCents)}</span>} source="active subscriptions" />
          <Row k="Rank" v={rankName(r.rank.current)} source="MRR against the rank ladder" />
          <Row k="Highest rank reached" v={rankName(rankHistory.best)} source="rank history" />
          {r.rank.next ? <Row k={`To ${rankName(r.rank.next)}`} v={`${formatEur(r.rank.toGoCents)} a month`} source="rank ladder" /> : null}
          <Row k="Active clients" v={formatInt(r.activeClients)} source="clients in Won, Building or Live" />
          <Row k="Open pipeline at package prices" v={<span className="text-gold">{formatEur(r.pipelineCents)}</span>} source="sit-down and proposal clients, package build price" />
        </dl>
        <Section title="Collected this month">
          <dl>
            <Row k="Builds" v={r.collected ? formatEur(r.collected.buildCents) : none} source="payments this month" />
            <Row k="Retainers" v={r.collected ? formatEur(r.collected.retainerCents) : none} source="payments this month" />
            <Row k="Tax reserve to set aside" v={r.reserveCents == null ? none : formatEur(r.reserveCents)} source="payments × (21% IVA + 20% IRPF) − reserve transfers" />
          </dl>
          <p className="mt-1 text-[12px] text-ink-faint">The reserve is a guide, not tax advice.</p>
        </Section>
        <Section title="MRR by week of the plan">
          {r.mrrByWeek.length ? (
            <ol className="grid grid-cols-2 gap-x-6">
              {r.mrrByWeek.map((c, k) => (
                <li key={k} className="flex justify-between py-0.5 text-[13px]">
                  <span className="text-ink-dim">Week {k + 1}</span>
                  <span className="tabular text-gold">{formatEur(c)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[14px] text-ink-dim">No data yet: weeks fill in once subscriptions sync.</p>
          )}
        </Section>
      </div>
    ),

    today: (
      <div className="flex flex-col gap-4">
        {today.editSla.length ? (
          <Section title="Edit requests near their 48-hour promise">
            <ul className="flex flex-col gap-1">
              {today.editSla.map((e) => {
                const left = (Date.parse(e.dueAt) - now) / HOUR;
                return (
                  <li key={e.id} className={cn("text-[14px]", left < 0 ? "text-danger" : "text-warn")}>
                    <span aria-hidden>{left < 0 ? STATUS_GLYPH.danger : STATUS_GLYPH.warn} </span>
                    <Link href={`/clients/${e.slug}`} className="rounded-xs text-ink hover:underline">
                      {e.name}
                    </Link>
                    : {e.request} <span className="tabular">({left < 0 ? `${Math.round(-left)} h over` : `${Math.round(left)} h left`})</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}
        <Section title={`All next actions (${today.all.length})`}>
          {today.all.length ? (
            <ol className="flex flex-col divide-y divide-line">
              {today.all.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`/clients/${t.slug}`} className="block truncate rounded-xs text-[14px] text-ink hover:underline">
                      {t.name}
                    </Link>
                    <p className="text-[13px] text-ink-dim">
                      {t.action}
                      {t.holder ? ` · ${t.holder}` : ""}
                    </p>
                  </div>
                  <span className={cn("tabular shrink-0 text-[12px]", t.dueState === "overdue" ? "text-danger" : t.dueState === "today" ? "text-warn" : "text-ink-dim")}>
                    {t.dueState ? `${t.dueState === "overdue" ? STATUS_GLYPH.danger : STATUS_GLYPH.warn} ${t.dueState}` : t.due ? t.due.slice(0, 10) : "no date"}
                  </span>
                  <DoneButton clientId={t.id} label={`${t.name}, ${t.action}`} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[14px] text-ink-dim">Clear. Go walk doors.</p>
          )}
        </Section>
      </div>
    ),

    pipeline: (
      <table className="w-full text-[14px]">
        <caption className="sr-only">Clients by stage</caption>
        <thead>
          <tr className="text-left text-[12px] text-ink-dim">
            <th className="py-1 font-medium">Stage</th>
            <th className="py-1 text-right font-medium">Cards</th>
            <th className="py-1 text-right font-medium">Stale</th>
            <th className="py-1 text-right font-medium">Value</th>
            <th className="py-1 text-right font-medium">Reached next</th>
          </tr>
        </thead>
        <tbody>
          {pipeline.map((s, k) => (
            <tr key={s.stage} className="border-t border-line">
              <td className="py-1.5 text-ink">{s.label}</td>
              <td className="tabular py-1.5 text-right">{s.count}</td>
              <td className={cn("tabular py-1.5 text-right", s.stale ? "text-warn" : "text-ink-dim")}>{s.stale ? `${STATUS_GLYPH.warn} ${s.stale}` : "0"}</td>
              <td className="tabular py-1.5 text-right text-gold" title="Source: package build price">
                {s.valueCents ? formatEur(s.valueCents) : "–"}
              </td>
              <td className="tabular py-1.5 text-right text-ink-dim">{k < pipeline.length - 1 && reached[k] ? `${Math.round((reached[k + 1] / reached[k]) * 100)}%` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),

    outreach: outreach ? (
      <div className="flex flex-col gap-4">
        {outreach.map((m) => (
          <Section key={m.metric} title={m.label}>
            <dl>
              <Row k="Team" v={`${formatInt(m.actual)} / ${formatInt(m.target)}`} source="goals_weekly, this week" />
              {m.byUser.map((u) => (
                <Row key={u.userId} k={u.name} v={`${formatInt(u.actual)} / ${formatInt(u.target)}`} />
              ))}
            </dl>
          </Section>
        ))}
      </div>
    ) : (
      <p className="text-[14px] text-ink-dim">
        Nothing logged this week.{" "}
        <Link href="/goals" className="rounded-xs text-amber hover:underline">
          Log your first doors in Goals
        </Link>
        .
      </p>
    ),

    builds: builds.length ? (
      <div className="flex flex-col gap-4">
        {builds.map((b) => (
          <Section key={b.id} title={`${b.stage === "won" ? "Won" : "Building"} · deposit ${b.deposit === "none" ? "unpaid" : b.deposit}`}>
            <Link href={`/clients/${b.slug}`} className="rounded-xs text-[15px] text-ink hover:underline">
              {b.name}
            </Link>
            {b.stages ? (
              <ol className="mt-2 grid grid-cols-4 gap-x-4 gap-y-1">
                {b.stages.map((f, k) => (
                  <li key={k} className="flex justify-between text-[12px]">
                    <span className="text-ink-dim">Stage {k + 1}</span>
                    <span className={cn("tabular", f === 1 ? "text-ink" : "text-ink-dim")}>{Math.round(f * 100)}%</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-[13px] text-ink-dim">No checklist yet.</p>
            )}
          </Section>
        ))}
      </div>
    ) : (
      <p className="text-[14px] text-ink-dim">No builds yet. The first Won client appears here.</p>
    ),

    health: health.length ? (
      <div className="flex flex-col gap-4">
        {health.map((h) => (
          <Section key={h.siteId} title={h.domain ?? "No domain yet"}>
            <Link href={`/clients/${h.slug}`} className="rounded-xs text-[15px] text-ink hover:underline">
              {h.name}
            </Link>
            <dl className="mt-1">
              <Row k="Uptime, 30 days" v={h.uptimePct == null ? none : `${h.uptimePct}%`} source="uptime monitor" />
              <Row k="Last deploy" v={h.lastDeployAt ? `${when(h.lastDeployAt)} · ${h.lastDeployStatus ?? "status unknown"}` : none} source="host" />
              <Row k="PageSpeed mobile" v={h.pagespeed ?? none} source="PageSpeed Insights" />
              <Row k="Open edit requests" v={h.edits.length} />
            </dl>
            {h.alerts.length ? (
              <ul className="mt-1 flex flex-col gap-0.5">
                {h.alerts.map((a, k) => (
                  <li key={k} className={cn("text-[13px]", a.severity === "critical" ? "text-danger" : "text-warn")}>
                    <span aria-hidden>{a.severity === "critical" ? STATUS_GLYPH.danger : STATUS_GLYPH.warn} </span>
                    {a.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        ))}
      </div>
    ) : (
      <p className="text-[14px] text-ink-dim">No live sites yet.</p>
    ),

    activity: activity.length ? (
      <ol className="flex flex-col divide-y divide-line">
        {activity.map((a) => (
          <li key={a.id} className="py-2 text-[14px]">
            <p className="tabular text-[12px] text-ink-faint">
              {when(a.at)}
              {a.actor ? ` · ${names[a.actor] ?? "Partner"}` : ""}
            </p>
            <p className="text-ink">
              {a.clientName ? <span>{a.clientName}: </span> : null}
              <span className="text-ink-dim">{describeActivity(a.kind, a.payload)}</span>
            </p>
          </li>
        ))}
      </ol>
    ) : (
      <p className="text-[14px] text-ink-dim">No activity yet.</p>
    ),
  };
}
