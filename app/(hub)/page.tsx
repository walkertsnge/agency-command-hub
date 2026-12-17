import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { EngineRoot, IgnitionCaption } from "@/components/command-center/engine-root";
import { LEGEND } from "@/components/command-center/palette";
import { focusDetails } from "@/components/command-center/bento/details";
import { ActivityTicker, BuildsPanel, HealthPanel, MissionStrip, OutreachPanel, PipelinePanel, RevenuePanel, TodayPanel } from "@/components/command-center/bento/panels";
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
    <EngineRoot scene={scene} activity={cc.activity} clientNames={cc.clientNames} details={focusDetails(cc)}>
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

      {/* The bento (A9): glass panels slide up over the core; each one is a lens on part of the engine. */}
      <div id="bento" data-bento className="bento relative z-10 pb-16">
        <MissionStrip plan={plan} gates={cc.gateChecks} i={0} />
        <RevenuePanel revenue={cc.revenue} i={1} />
        <TodayPanel today={cc.today} now={cc.now} i={2} />
        <PipelinePanel stages={cc.pipeline} i={3} />
        <OutreachPanel outreach={cc.outreach} i={4} />
        <BuildsPanel builds={cc.builds} i={5} />
        <HealthPanel health={cc.health} now={cc.now} i={6} />
        <ActivityTicker activity={cc.activity} i={7} />
      </div>
    </EngineRoot>
  );
}
