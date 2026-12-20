import "server-only";
import type { Goal } from "@/components/goals/daily-goals";
import type { Checkpoint, GateState } from "@/components/goals/plan-tracker";
import type { WeekRow } from "@/components/goals/weekly-log";
import { requireMember } from "@/lib/auth/session";
import { listMembers } from "@/lib/clients/queries";
import { addDays, dailyStreak, isReviewTime, METRICS } from "@/lib/goals";
import { MRR_STATUSES } from "@/lib/money-view";
import { madridDate, madridWeekStart, parsePhases, phaseInPlay, planDay, planLength } from "@/lib/plan";
import { rankState } from "@/lib/ranks";
import { createClient } from "@/lib/supabase/server";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : null);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function readCheckpoints(targets: unknown): Checkpoint[] {
  const list = obj(targets).checkpoints;
  return (Array.isArray(list) ? list : []).map(obj).flatMap((c) => {
    const day = num(c.day);
    return day == null ? [] : [{ day, clients: num(c.clients_signed), note: str(c.clients_note), collectedCents: num(c.collected_cents), mrrCents: num(c.mrr_cents), activity: str(c.activity) }];
  });
}

/** Everything on /goals. Opens the current week and today's goals first, in case the scheduler has not run yet. */
export async function getGoals() {
  const me = await requireMember();
  const supabase = await createClient();
  await supabase.rpc("goals_open");
  const now = Date.now();
  const today = madridDate(now);
  const week = madridWeekStart(now);

  const [members, weeklyQ, dailyQ, historyQ, reviewsQ, planQ, gatesQ, ranksQ, bestQ, subsQ, paidQ, liveQ] = await Promise.all([
    listMembers(),
    supabase.from("goals_weekly").select("metric, target, actual, user_id").eq("week_start", week),
    supabase.from("goals_daily").select("id, text, done, user_id, sort").eq("date", today).order("sort").order("id"),
    supabase.from("goals_daily").select("date, done, user_id").gte("date", addDays(today, -120)),
    supabase.from("weekly_reviews").select("week_start, user_id, worked, change").order("week_start", { ascending: false }).limit(12),
    supabase.from("plan").select("start_date, phases, targets").maybeSingle(),
    supabase.rpc("plan_gates"),
    supabase.from("ranks").select("position, tier, name, level, mrr_cents").order("position"),
    supabase.from("rank_history").select("position").order("position", { ascending: false }).limit(1),
    supabase.from("subscriptions").select("monthly_cents, status"),
    supabase.from("payments").select("amount_cents, kind"),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("stage", "live"),
  ]);
  if (weeklyQ.error || dailyQ.error || planQ.error || ranksQ.error || subsQ.error) throw new Error("Could not load the goals");

  const people = [...members].sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id));
  const weekly: WeekRow[] = METRICS.map((m) => {
    const of = (id: string) => weeklyQ.data.find((r) => r.metric === m.key && r.user_id === id);
    return {
      metric: m.key,
      mine: { actual: of(me.id)?.actual ?? 0, target: of(me.id)?.target ?? 0 },
      others: people.filter((p) => p.id !== me.id).map((p) => ({ name: p.name, actual: of(p.id)?.actual ?? 0, target: of(p.id)?.target ?? 0 })),
    };
  });
  const goalsOf = (id: string): Goal[] => dailyQ.data.filter((g) => g.user_id === id).map(({ id, text, done }) => ({ id, text, done }));
  const reviews = reviewsQ.data ?? [];
  const mine = reviews.find((r) => r.week_start === week && r.user_id === me.id);

  const phases = parsePhases(planQ.data?.phases);
  const gates: Record<string, GateState> = Object.fromEntries((gatesQ.data ?? []).map((g) => [g.gate_key, { value: g.value, met: g.met }]));
  const startDate = planQ.data?.start_date ?? null;
  const day = startDate ? planDay(startDate, now) : null;

  const active = subsQ.data.filter((s) => MRR_STATUSES.includes(s.status));
  const mrrCents = subsQ.data.length ? active.reduce((n, s) => n + s.monthly_cents, 0) : null;

  return {
    me,
    weekly,
    daily: { mine: goalsOf(me.id), others: people.filter((p) => p.id !== me.id).map((p) => ({ name: p.name, goals: goalsOf(p.id) })) },
    streaks: people.map((p) => ({ id: p.id, name: p.id === me.id ? "You" : p.name, days: dailyStreak((historyQ.data ?? []).filter((g) => g.user_id === p.id), today) })),
    review: {
      worked: mine?.worked ?? "",
      change: mine?.change ?? "",
      due: isReviewTime(today) && !mine?.worked && !mine?.change,
      past: reviews.filter((r) => r !== mine && (r.worked || r.change)).map((r) => ({ week: r.week_start, name: members.find((m) => m.id === r.user_id)?.name ?? "Partner", worked: r.worked, change: r.change })),
    },
    plan: {
      startDate,
      day,
      days: planLength(phases),
      phases,
      current: day == null ? null : phaseInPlay(phases, day, new Set(Object.keys(gates).filter((k) => gates[k].met))),
      gates,
      checkpoints: readCheckpoints(planQ.data?.targets),
      note: str(obj(planQ.data?.targets).note),
    },
    rank: { ranks: ranksQ.data, state: rankState(ranksQ.data, mrrCents ?? 0), mrrCents, bestPosition: bestQ.data?.[0]?.position ?? 0 },
    /** What page-only clients add to: they pay once, so they do not move the rank. */
    builds: {
      delivered: liveQ.count ?? null,
      incomeCents: paidQ.data?.length ? paidQ.data.filter((p) => p.kind !== "retainer").reduce((n, p) => n + p.amount_cents, 0) : null,
    },
  };
}
