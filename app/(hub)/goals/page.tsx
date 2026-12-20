import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DailyGoals, WeeklyReview } from "@/components/goals/daily-goals";
import { PlanTracker } from "@/components/goals/plan-tracker";
import { WeeklyLog } from "@/components/goals/weekly-log";
import { RankBadge, RankBar } from "@/components/rank/badge";
import { RankLadder } from "@/components/rank/ladder";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/lib/auth/roles";
import { formatDate, formatEur, formatInt } from "@/lib/format";
import { getGoals } from "@/lib/goals-page";
import { rankName } from "@/lib/ranks";

export const metadata: Metadata = { title: "Goals" };

function Section({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <h2 id={`${id}-title`} className="text-[20px] font-medium text-ink">
        {title}
      </h2>
      {note ? <p className="mt-1 max-w-prose text-[14px] text-ink-dim">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function GoalsPage() {
  const g = await getGoals();
  const { current, next, progress, toGoCents } = g.rank.state;
  const best = g.rank.ranks.find((r) => r.position === g.rank.bestPosition) ?? null;
  const shown = current ?? next;
  return (
    <>
      <PageHeader title="Goals" />
      <div className="flex flex-col gap-12">
        <section aria-label="Your rank" className="panel flex flex-wrap items-center gap-x-8 gap-y-4 p-5">
          {shown ? <RankBadge position={shown.position} size={140} dimmed={!current} priority className="-my-3" /> : null}
          <div className="min-w-[240px] flex-1">
            <p className="text-[28px] leading-none font-medium text-ink" title="Source: MRR against the rank ladder">
              {rankName(current)}
            </p>
            <p className="tabular mt-2 text-[14px] text-ink-dim" title="Source: active subscriptions">
              {g.rank.mrrCents == null ? "MRR: no data yet" : <span className="text-gold">{formatEur(g.rank.mrrCents)}</span>}
              {g.rank.mrrCents == null ? null : " a month"}
              {best && best.position > (current?.position ?? 0) ? ` · highest so far: ${rankName(best)}` : null}
            </p>
            {next ? (
              <>
                <RankBar progress={progress} from={current} to={next} label={`Progress to ${rankName(next)}`} className="mt-3 max-w-[420px]" />
                <p className="tabular mt-2 text-[14px] text-ink-dim">
                  <span className="text-ink">{formatEur(toGoCents)}</span> a month to {rankName(next)}
                </p>
              </>
            ) : null}
          </div>
          <dl className="flex gap-8 border-line sm:border-l sm:pl-8">
            <div title="Source: clients in the Live stage">
              <dt className="label">Sites delivered</dt>
              <dd className="tabular mt-1 text-[22px] font-medium text-ink">{g.builds.delivered == null ? "–" : formatInt(g.builds.delivered)}</dd>
            </div>
            <div title="Source: payments that are not retainers, all time, ex-IVA">
              <dt className="label">Build income</dt>
              <dd className="tabular mt-1 text-[22px] font-medium text-gold">{g.builds.incomeCents == null ? <span className="text-[15px] text-ink-dim">No data yet</span> : formatEur(g.builds.incomeCents)}</dd>
            </div>
          </dl>
        </section>

        <Section id="week" title="This week" note="Tap as you go. Each of you logs your own numbers; the bar is the team's.">
          <WeeklyLog rows={g.weekly} />
        </Section>

        <div className="grid gap-12 lg:grid-cols-2 lg:gap-8">
          <Section id="today" title="Today">
            <ul aria-label="Streaks" className="mb-4 flex flex-wrap gap-2 text-[13px]">
              {g.streaks.map((s) => (
                <li key={s.id} className="rounded-pill border border-line-hi px-3 py-1 text-ink-dim" title="Days in a row with every daily goal ticked. A quiet weekend does not break it.">
                  {s.name}: <span className="tabular text-ink">{s.days}</span> day{s.days === 1 ? "" : "s"} in a row
                </li>
              ))}
            </ul>
            <DailyGoals mine={g.daily.mine} others={g.daily.others} />
          </Section>
          <Section id="review" title="Friday review">
            <WeeklyReview worked={g.review.worked} change={g.review.change} due={g.review.due} />
            {g.review.past.length ? (
              <details className="mt-5 border-t border-line pt-4">
                <summary className="cursor-pointer text-[14px] text-ink-dim hover:text-ink">Earlier reviews</summary>
                <ul className="mt-3 flex flex-col gap-4">
                  {g.review.past.map((r) => (
                    <li key={`${r.week}-${r.name}`} className="text-[14px] whitespace-pre-line">
                      <p className="label">
                        Week of {formatDate(r.week)} · {r.name}
                      </p>
                      {r.worked ? <p className="mt-1 text-ink">{r.worked}</p> : null}
                      {r.change ? <p className="mt-1 text-ink-dim">Change: {r.change}</p> : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Section>
        </div>

        <Section id="ranks" title="The ladder" note="Your rank follows the MRR you hold now, ex-IVA. It goes up with every monthly client, and it can go down.">
          <RankLadder ranks={g.rank.ranks} currentPosition={current?.position ?? 0} bestPosition={g.rank.bestPosition} />
        </Section>

        <Section id="plan" title="90-day plan" note="A guideline to look at when you need it. Nothing here changes your rank.">
          <PlanTracker {...g.plan} canEdit={can(g.me.role, "manage_plan")} />
        </Section>
      </div>
    </>
  );
}
