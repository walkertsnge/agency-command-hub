import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { EngineRoot, IgnitionCaption } from "@/components/command-center/engine-root";
import { LEGEND } from "@/components/command-center/palette";
import { focusDetails } from "@/components/command-center/bento/details";
import { ActivityTicker, AlertsPanel, BuildsPanel, HealthPanel, MissionStrip, OutreachPanel, PipelinePanel, RevenuePanel, TodayPanel } from "@/components/command-center/bento/panels";
import { RankBadge, RankBar } from "@/components/rank/badge";
import { RankUp } from "@/components/rank/rank-up";
import { getCommandCenter } from "@/lib/command-center";
import { formatEur } from "@/lib/format";
import { splitTotal } from "@/lib/money-view";
import { rankName } from "@/lib/ranks";

/** Stages that carry a value stream into the core (A8). */
const STREAMED = new Set(["sitdown_booked", "proposal_sent", "won", "building", "live"]);

export const metadata: Metadata = { title: "Command Center" };

/** A rank reached longer ago than this is no longer news. */
const FRESH = 14 * 86_400_000;

// Every figure is computed from rows or says "No data yet" (principle 5).
export default async function CommandCenter() {
  const cc = await getCommandCenter();
  const { plan, scene, rankHistory } = cc;
  const { current, next, progress, toGoCents } = cc.revenue.rank;
  const total = splitTotal(cc.revenue.collectedToDate);
  const move = rankHistory.last;
  const recent = move && cc.now - Date.parse(move.at) < FRESH ? move : null;
  const date = new Date().toLocaleDateString("en-IE", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });

  // Top left under the title, like a HUD: the core in the middle stays clear.
  const rankPlate = (
    <div
      data-testid="rank"
      className="mt-7 flex items-center gap-4 max-sm:mt-5 max-sm:gap-3"
    >
      {current ?? next ? <RankBadge position={(current ?? next)!.position} size={124} dimmed={!current} priority className="-my-5 -ml-4 -mr-2 max-sm:-my-3 max-sm:-ml-2 max-sm:-mr-1 max-sm:size-[84px]" /> : null}
      <div className="min-w-0">
        <p className="font-display text-[26px] leading-none font-light tracking-[0.12em] uppercase text-ink max-sm:text-[22px]" title="Source: MRR against the rank ladder">
          {rankName(current)}
        </p>
        <p className="tabular mt-1.5 text-[13px] text-ink-dim" title="Source: subscriptions (active retainers)">
          {scene.mrrCents == null ? "MRR: no data yet" : <span className="text-[15px] text-gold">{formatEur(scene.mrrCents)}</span>}
          {scene.mrrCents == null ? null : " a month"}
        </p>
        <p className="tabular mt-1 text-[13px] text-ink-dim" title="Source: payments, all time, ex-IVA" data-testid="hero-total">
          {total == null ? "Total revenue: no data yet" : <span className="text-[15px] text-gold">{formatEur(total)}</span>}
          {total == null ? null : " total revenue"}
        </p>
        {next ? (
          <>
            <RankBar progress={progress} from={current} to={next} label={`Progress to ${rankName(next)}`} className="mt-2.5 w-[min(240px,60vw)]" />
            <p className="tabular mt-1.5 text-[12px] text-ink-dim">
              <span className="text-ink">{formatEur(toGoCents)}</span> to {rankName(next)}
            </p>
          </>
        ) : null}
        {recent && !recent.up ? <p className="mt-1 text-[12px] text-ink-dim">Down from {rankName(recent.previous)}. Highest so far: {rankName(rankHistory.best)}.</p> : null}
      </div>
    </div>
  );

  return (
    <EngineRoot scene={scene} activity={cc.activity} clientNames={cc.clientNames} details={focusDetails(cc)}>
      {/* The hero is a 100svh spacer: the core floats in the fixed canvas behind it; text only in the top corners. */}
      <section data-hero aria-label="Command Center overview" className="relative -mx-4 -mt-6 flex h-[calc(100svh-3.5rem)] flex-col px-4 pt-6 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-8 lg:h-svh">
        <div className="engine-fade flex flex-wrap items-start justify-between gap-6">
          <div className="reveal" style={{ "--i": 0 } as CSSProperties}>
            <h1 className="page-title">Command Center</h1>
            <p className="mt-2 text-[14px] text-ink-dim">
              {date}
              {plan.set && plan.day >= 1 && plan.day <= plan.days ? <span title={`Source: plan start date ${plan.startDate}`}>{` · day ${plan.day} of ${plan.days}`}</span> : null}
            </p>
            {rankPlate}
          </div>
          <div className="reveal text-right text-[12px] leading-relaxed text-ink-dim max-sm:text-left" style={{ "--i": 1 } as CSSProperties}>
            <ul className="flex flex-col items-end gap-1 max-sm:flex-row max-sm:flex-wrap max-sm:gap-x-4 max-sm:items-start" aria-label="Client nodes by stage">
              {LEGEND.map((l) => (
                <li key={l.label} className="flex items-center gap-2">
                  {l.label}
                  <span aria-hidden className="size-2 rounded-full" style={l.hollow ? { boxShadow: `inset 0 0 0 1px ${l.color}` } : { background: l.color, opacity: l.opacity }} />
                </li>
              ))}
            </ul>
            {scene.clients.some((c) => STREAMED.has(c.stage) && c.valueSource === "package") ? (
              <p className="mt-2" title="Stream speed follows each client’s value: its package price until it has a subscription, then that">
                Stream speed = package value until payments sync
              </p>
            ) : null}
            {!cc.hasClients ? <p className="mt-2 text-ink">No clients yet: each lead you add becomes a node of light.</p> : null}
          </div>
        </div>

        {/* Under the core: only the moment captions. The core itself stays clear. */}
        <div className="engine-readout mt-auto mb-24 flex flex-col items-center text-center">
          {scene.dormant ? <p className="mb-3 text-[14px] text-ink">Add your first lead to wake the engine</p> : null}
          <IgnitionCaption />
        </div>
        <a href="#bento" className="engine-fade absolute bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 rounded-xs px-2 py-1 text-[12px] text-ink-dim hover:text-amber">
          Scroll to open
          <span aria-hidden className="scroll-cue-line block h-6 w-px bg-current" />
        </a>
      </section>

      {/* The bento (A9): glass panels slide up over the core; each one is a lens on part of the engine. */}
      <div id="bento" data-bento className="bento relative z-10 pb-16">
        <AlertsPanel alerts={cc.alerts} i={0} />
        <RevenuePanel revenue={cc.revenue} i={1} />
        <TodayPanel today={cc.today} i={2} />
        <PipelinePanel stages={cc.pipeline} i={3} />
        <OutreachPanel outreach={cc.outreach} i={4} />
        <BuildsPanel builds={cc.builds} i={5} />
        <HealthPanel health={cc.health} now={cc.now} i={6} />
        <MissionStrip plan={plan} gates={cc.gateChecks} i={7} />
        <ActivityTicker activity={cc.activity} i={8} />
      </div>
      {recent?.up && current ? <RankUp id={recent.id} rank={current} next={next} /> : null}
    </EngineRoot>
  );
}
