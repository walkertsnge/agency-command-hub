import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Hero } from "@/components/command-center/hero";
import { LEGEND, type RingState } from "@/components/command-center/palette";
import { ActivityFeed, NextSteps, PlanTracker, RevealPanel } from "@/components/command-center/panels";
import { EmptyState } from "@/components/ui/empty-state";
import { StatFigure } from "@/components/ui/stat-figure";
import { getCommandCenter } from "@/lib/command-center";
import { formatEur } from "@/lib/format";
import { PLAN_DAYS } from "@/lib/plan";

export const metadata: Metadata = { title: "Command Center" };

const onGlass = "border-0 bg-bg/70 backdrop-blur-[2px]";

// Every figure is computed from rows or says "No data yet" (principle 5). Money arrives with M4.
export default async function CommandCenter() {
  const cc = await getCommandCenter();
  const { plan } = cc;

  const ring: RingState[] = plan.set
    ? plan.phases.map((p, k) => (plan.day > p.end_day ? "done" : k === plan.current ? "current" : "future"))
    : ["future", "future", "future"];
  const today = plan.set && plan.day >= 1 && plan.day <= PLAN_DAYS && plan.current != null ? (plan.current + plan.progress) / plan.phases.length : null;
  const phase = plan.set && plan.current != null ? plan.phases[plan.current] : null;
  const date = new Date().toLocaleDateString("en-IE", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <Hero clients={cc.orbit} mrrProgress={null} ring={ring} today={today} className="-mx-4 -mt-6 mb-6 sm:-mx-8 sm:-mt-8 sm:mb-8">
        <div className="flex flex-wrap items-start justify-between gap-6 px-4 pt-6 sm:px-8 sm:pt-8">
          <div className="reveal" style={{ "--i": 0 } as CSSProperties}>
            <h1 className="font-display text-[clamp(34px,4.4vw,56px)] leading-[1.02] font-bold tracking-[-0.02em] text-ink">Command Center</h1>
            <p className="mt-2 text-[14px] text-ink-dim">
              {plan.set ? (
                <>
                  <span className="tabular text-ink">{plan.day < 1 ? `Day 1 in ${1 - plan.day} days` : `Day ${plan.day} of ${PLAN_DAYS}`}</span>
                  {phase ? ` · Phase ${plan.current! + 1}, ${phase.name}` : null}
                </>
              ) : (
                <Link href="/settings" className="text-signal hover:underline">
                  Set the plan start date
                </Link>
              )}
              {` · ${date}`}
            </p>
          </div>
          <div className="reveal tabular text-right text-[12px] leading-relaxed text-ink-dim max-sm:text-left" style={{ "--i": 1 } as CSSProperties}>
            <p>Core glow tracks MRR toward the day-90 target</p>
            <p className="text-ink">MRR: No data yet</p>
            <ul className="mt-2 flex flex-wrap justify-end gap-x-3 gap-y-1 max-sm:justify-start" aria-label="Client points by stage">
              {LEGEND.map((l) => (
                <li key={l.label} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-1.5" style={{ background: l.color }} />
                  {l.label}
                </li>
              ))}
            </ul>
            {!cc.hasClients ? <p className="mt-2 text-ink">No clients yet: each lead you add becomes a point of light.</p> : null}
          </div>
        </div>

        <div aria-hidden className="h-[clamp(200px,34vh,380px)]" />

        <section aria-label="Key figures" className="grid grid-cols-2 gap-px border-t border-line bg-line/60 xl:grid-cols-4">
          <StatFigure className={`reveal [--i:2] ${onGlass}`} label="MRR" value={null} format="eur" source="subscriptions (active retainers), from M4" />
          <StatFigure className={`reveal [--i:3] ${onGlass}`} label="Collected this month" value={null} format="eur" source="payments, from M4" />
          <StatFigure
            className={`reveal [--i:4] ${onGlass}`}
            label="Active clients"
            value={cc.activeClients}
            source="clients in Won, Building or Live"
            footer={
              <span className="tabular" title="Source: build fees of clients in Sit-down booked and Proposal sent">
                pipeline {formatEur(cc.pipelineCents)}
              </span>
            }
          />
          <StatFigure className={`reveal [--i:5] ${onGlass}`} label="Tax reserve" value={null} format="eur" source="payments × (21% IVA + 20% IRPF) − reserve_transfers, from M4" />
        </section>
      </Hero>

      <div className="grid gap-4 xl:grid-cols-12">
        <PlanTracker plan={plan} activeClients={cc.activeClients} i={6} />
        <RevealPanel i={7} id="alerts" title="Alerts" className="xl:col-span-4">
          <EmptyState title="No alerts">The alerts engine starts in M5.</EmptyState>
        </RevealPanel>
        <NextSteps steps={cc.nextSteps} i={8} />
        <ActivityFeed items={cc.activity} names={cc.names} i={9} />
      </div>
    </>
  );
}
