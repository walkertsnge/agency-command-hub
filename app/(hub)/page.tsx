import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { EngineRoot, IgnitionCaption } from "@/components/command-center/engine-root";
import { LEGEND } from "@/components/command-center/palette";
import { ActivityFeed, NextSteps, PlanTracker, RevealPanel } from "@/components/command-center/panels";
import { StatFigure } from "@/components/ui/stat-figure";
import { getCommandCenter } from "@/lib/command-center";
import { formatEur } from "@/lib/format";
import { PLAN_DAYS } from "@/lib/plan";

/** Stages that carry a value stream into the core (A8). */
const STREAMED = new Set(["sitdown_booked", "proposal_sent", "won", "building", "live"]);

export const metadata: Metadata = { title: "Command Center" };

// Every figure is computed from rows or says "No data yet" (principle 5). Money arrives with M4.
export default async function CommandCenter() {
  const cc = await getCommandCenter();
  const { plan, scene } = cc;
  const phase = plan.set && plan.current != null ? plan.phases[plan.current] : null;
  const date = new Date().toLocaleDateString("en-IE", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });

  return (
    <EngineRoot scene={scene} activity={cc.activity} clientNames={cc.clientNames}>
      {/* The hero is a 100svh spacer: the core floats in the fixed canvas behind it; text only in the top corners. */}
      <section data-hero aria-label="Command Center overview" className="relative -mx-4 -mt-6 flex h-[calc(100svh-3.5rem)] flex-col px-4 pt-6 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-8 lg:h-svh">
        <div className="engine-fade flex flex-wrap items-start justify-between gap-6">
          <div className="reveal" style={{ "--i": 0 } as CSSProperties}>
            <h1 className="page-title">Command Center</h1>
            <p className="mt-2 text-[14px] text-ink-dim">
              {plan.set ? (
                <>
                  <span className="tabular text-ink">{plan.day < 1 ? `Day 1 in ${1 - plan.day} days` : `Day ${plan.day} of ${PLAN_DAYS}`}</span>
                  {phase ? ` · Phase ${plan.current! + 1}, ${phase.name}` : null}
                </>
              ) : (
                <Link href="/settings" className="rounded-xs text-amber hover:underline">
                  Set the plan start date
                </Link>
              )}
              {` · ${date}`}
            </p>
          </div>
          <div className="reveal text-right text-[12px] leading-relaxed text-ink-dim max-sm:text-left" style={{ "--i": 1 } as CSSProperties}>
            <ul className="flex flex-col items-end gap-1 max-sm:items-start" aria-label="Client nodes by stage">
              {LEGEND.map((l) => (
                <li key={l.label} className="flex items-center gap-2">
                  {l.label}
                  <span aria-hidden className="size-2 rounded-full" style={l.hollow ? { boxShadow: `inset 0 0 0 1px ${l.color}` } : { background: l.color, opacity: l.opacity }} />
                </li>
              ))}
            </ul>
            {scene.clients.some((c) => STREAMED.has(c.stage) && c.valueSource === "package") ? (
              <p className="mt-2" title="Stream speed follows each client’s value: its package price until Stripe syncs (M4), then the subscription">
                Stream speed = package value until payments sync
              </p>
            ) : null}
            {!cc.hasClients ? <p className="mt-2 text-ink">No clients yet: each lead you add becomes a node of light.</p> : null}
          </div>
        </div>

        {/* Under the core: the readout. It fades out as the Revenue panel takes over. */}
        <div className="engine-readout mt-auto mb-16 flex flex-col items-center text-center">
          {scene.dormant ? <p className="mb-3 text-[14px] text-ink">{cc.hasClients ? "Set the plan start date to wake the engine" : "Add your first lead to wake the engine"}</p> : null}
          <p className="hud-label">MRR toward the day-90 target</p>
          {scene.mrrCents == null ? (
            <p className="tabular mt-1 text-[clamp(20px,2vw,28px)] text-ink-dim" title="Source: subscriptions, from M4">
              MRR: No data yet
            </p>
          ) : (
            <p className="tabular text-readout mt-1 leading-none font-medium tracking-[-0.02em] text-gold" title="Source: subscriptions (active retainers)">
              {formatEur(scene.mrrCents)}
              {scene.mrrTargetCents ? <span className="text-ink-dim"> / {formatEur(scene.mrrTargetCents)}</span> : null}
            </p>
          )}
          <IgnitionCaption />
        </div>
        <a href="#bento" className="engine-fade absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 rounded-xs px-2 py-1 text-[12px] text-ink-dim hover:text-amber">
          Scroll to open
          <span aria-hidden className="scroll-cue-line block h-6 w-px bg-current" />
        </a>
      </section>

      <div id="bento" data-bento className="bento relative z-10 pb-16">
        <PlanTracker plan={plan} activeClients={cc.activeClients} i={0} />
        <div className="reveal col-span-12 grid grid-cols-2 gap-4 xl:grid-cols-4" style={{ "--i": 1 } as CSSProperties}>
          <StatFigure label="MRR" value={cc.revenue.mrrCents} format="eur" source="subscriptions (active retainers), from M4" />
          <StatFigure label="Collected this month" value={cc.revenue.collected ? cc.revenue.collected.buildCents + cc.revenue.collected.retainerCents : null} format="eur" source="payments, from M4" />
          <StatFigure
            label="Active clients"
            value={cc.activeClients}
            source="clients in Won, Building or Live"
            footer={
              <span className="tabular" title="Source: build fees of clients in Sit-down booked and Proposal sent">
                pipeline {formatEur(cc.revenue.pipelineCents)}
              </span>
            }
          />
          <StatFigure label="Tax reserve" value={cc.revenue.reserveCents} format="eur" source="payments × (21% IVA + 20% IRPF) − reserve_transfers, from M4" />
        </div>
        <NextSteps steps={cc.today.items} i={2} />
        <ActivityFeed items={cc.activity} names={cc.names} i={3} />
        <RevealPanel i={4} id="alerts" title="Alerts" className="col-span-12">
          <p className="text-[14px] text-ink-dim">The alerts engine starts in M5.</p>
        </RevealPanel>
      </div>
    </EngineRoot>
  );
}
