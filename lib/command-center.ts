import "server-only";
import type { SceneClient, SceneData } from "@/components/command-center/scene-data";
import type { RingState } from "@/components/command-center/palette";
import { getProfile } from "@/lib/auth/session";
import { taxReserve } from "@/lib/money";
import { MRR_STATUSES } from "@/lib/money-view";
import { listMembers, listPackages, listPipeline } from "@/lib/clients/queries";
import { daysSince, STAGE_LABEL, type DepositStatus, type Stage } from "@/lib/pipeline";
import { madridDate, madridMidnightIso, madridWeekStart, parsePhases, phaseIndex, phaseProgress, planDay, PLAN_DAYS, type PlanPhase } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

export type PlanState =
  | { set: false }
  | { set: true; startDate: string; day: number; phases: PlanPhase[]; current: number | null; progress: number };

export type TodayItem = { id: string; slug: string; name: string; action: string; due: string | null; dueState: "today" | "overdue" | null; holder: string | null };
export type DailyGoal = { id: string; text: string; done: boolean };
export type EditSla = { id: string; slug: string; name: string; request: string; dueAt: string; hoursLeft: number };
/** One gate criterion of the current phase: its value from rows (null when nothing records it yet) and whether it is met. */
export type GateCheck = { key: string; label: string; metric: string; target: number; value: number | null; met: boolean | null; source: string };
export type PipelineStage = { stage: Stage; label: string; count: number; stale: number; valueCents: number };
export type OutreachMetric = { metric: string; label: string; actual: number; target: number; byUser: { userId: string; name: string; actual: number; target: number }[] };
export type BuildRow = { id: string; slug: string; name: string; stage: Stage; checklistPct: number | null; stages: number[] | null; deposit: DepositStatus };
export type HealthRow = {
  siteId: string;
  clientId: string;
  slug: string;
  name: string;
  domain: string | null;
  uptimePct: number | null;
  uptimeStatus: string | null;
  lastDeployAt: string | null;
  lastDeployStatus: string | null;
  pagespeed: number | null;
  edits: { id: string; dueAt: string }[];
  alerts: { severity: "info" | "warn" | "critical"; message: string }[];
};
export type ActivityRow = { id: string; kind: string; payload: unknown; actor: string | null; at: string; clientId: string | null; clientName: string | null };
export type Revenue = {
  /** null until the first subscription. */
  mrrCents: number | null;
  targetCents: number | null;
  /** End-of-week MRR for each week of the plan so far (only from subscription rows). */
  mrrByWeek: number[];
  collected: { buildCents: number; retainerCents: number } | null;
  /** payments × (21% IVA + 20% IRPF) − reserve_transfers: a guide, not tax advice. */
  reserveCents: number | null;
  pipelineCents: number;
  /** For "required pace": the Core package's monthly price and weeks left in the plan. */
  coreMonthlyCents: number | null;
  weeksLeft: number | null;
};

const ACTIVE: Stage[] = ["won", "building", "live"];
const OPEN: Stage[] = ["sitdown_booked", "proposal_sent"];
const FUNNEL: Stage[] = ["lead", "demo_built", "contacted", "sitdown_booked", "proposal_sent", "won", "building", "live"];
export const OUTREACH = [
  ["doors", "Doors"],
  ["demo_sites", "Demo sites"],
  ["conversations", "Conversations"],
  ["sitdowns", "Sit-downs"],
  ["deals_closed", "Deals"],
] as const;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const STALE_DAYS = 10;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/**
 * Everything the Command Center can show, from real rows only (principle 5). A query that fails or finds no
 * rows leaves its value null, and the panel says "No data yet" rather than guessing.
 */
export async function getCommandCenter() {
  const supabase = await createClient();
  const now = Date.now();
  const today = madridDate(now);
  const midnight = madridMidnightIso(now);
  const weekStart = madridWeekStart(now);
  const monthStart = `${today.slice(0, 8)}01`;

  const [cards, members, packages, me, planQ, activityQ, todayCountQ, touchedQ, subsQ, payQ, payCountQ, reserveQ, dailyQ, weeklyQ, editsQ, sitesQ, itemsQ, alertsQ] = await Promise.all([
    listPipeline(),
    listMembers(),
    listPackages(),
    getProfile(),
    supabase.from("plan").select("start_date, phases, targets").maybeSingle(),
    supabase.from("activity").select("id, kind, payload, actor, at, client_id").order("at", { ascending: false }).limit(8),
    supabase.from("activity").select("id", { count: "exact", head: true }).gte("at", midnight),
    supabase.from("activity").select("client_id, at").gte("at", new Date(now - 24 * HOUR).toISOString()).not("client_id", "is", null).order("at", { ascending: false }),
    supabase.from("subscriptions").select("client_id, monthly_cents, status, started_at, canceled_at"),
    supabase.from("payments").select("amount_cents, kind, paid_at").gte("paid_at", monthStart),
    supabase.from("payments").select("amount_cents"),
    supabase.from("reserve_transfers").select("amount_cents"),
    supabase.from("goals_daily").select("id, text, done, user_id, sort").eq("date", today).order("sort"),
    supabase.from("goals_weekly").select("metric, target, actual, user_id").eq("week_start", weekStart),
    supabase.from("edit_requests").select("id, client_id, site_id, request, due_at").is("done_at", null).order("due_at"),
    supabase.from("sites").select("id, client_id, kind, domain, prod_url, preview_url, status, uptime_pct_30d, uptime_status, last_deploy_at, last_deploy_status, pagespeed_mobile"),
    supabase.from("checklist_items").select("site_id, stage_no, done"),
    supabase
      .from("alerts")
      .select("id, client_id, severity, message")
      .is("resolved_at", null)
      .or(`snoozed_until.is.null,snoozed_until.lt.${new Date(now).toISOString()}`),
  ]);

  const names = new Map(members.map((m) => [m.id, m.name]));
  const byId = new Map(cards.map((c) => [c.id, c]));
  const plan = planQ.data;

  // Plan
  let planState: PlanState = { set: false };
  const phases = parsePhases(plan?.phases);
  if (plan?.start_date) {
    const day = planDay(plan.start_date, now);
    const current = phaseIndex(phases, day);
    planState = { set: true, startDate: plan.start_date, day, phases, current, progress: current == null ? 0 : phaseProgress(phases[current], day) };
  }
  const targets = obj(plan?.targets);
  const mrrTargetCents = num(targets.mrr_day90_cents);
  const weeklyDefaults = obj(targets.weekly);

  // Money: MRR only from subscription rows; with none, it is unknown, not zero.
  const subs = subsQ.data ?? [];
  const activeSubs = subs.filter((s) => MRR_STATUSES.includes(s.status));
  const mrrCents = subs.length ? activeSubs.reduce((sum, s) => sum + s.monthly_cents, 0) : null;
  const subByClient = new Map<string, number>();
  for (const s of activeSubs) if (s.client_id) subByClient.set(s.client_id, (subByClient.get(s.client_id) ?? 0) + s.monthly_cents);

  const mrrByWeek: number[] = [];
  if (subs.length && planState.set) {
    const start = Date.parse(`${planState.startDate}T00:00:00Z`);
    for (let w = 1; w <= 13 && start + (w - 1) * 7 * DAY <= now; w++) {
      const end = Math.min(now, start + w * 7 * DAY);
      mrrByWeek.push(subs.filter((s) => (MRR_STATUSES.includes(s.status) || s.canceled_at) && s.started_at && Date.parse(s.started_at) <= end && (!s.canceled_at || Date.parse(s.canceled_at) > end)).reduce((n, s) => n + s.monthly_cents, 0));
    }
  }
  const pays = payQ.data ?? [];
  const allPays = payCountQ.data ?? [];
  const anyPayments = allPays.length > 0;
  const collectedAllCents = anyPayments ? allPays.reduce((n, p) => n + p.amount_cents, 0) : null;
  const collected = anyPayments
    ? {
        buildCents: pays.filter((p) => p.kind !== "retainer").reduce((n, p) => n + p.amount_cents, 0),
        retainerCents: pays.filter((p) => p.kind === "retainer").reduce((n, p) => n + p.amount_cents, 0),
      }
    : null;
  // All-time on both sides: `pays` is this month only.
  const reserveCents = taxReserve(allPays, reserveQ.data ?? []);
  const pipelineCents = cards.filter((c) => OPEN.includes(c.stage)).reduce((sum, c) => sum + (c.package?.build_cents ?? 0), 0);
  const core = packages.find((p) => p.key === "core");
  const revenue: Revenue = {
    mrrCents,
    targetCents: mrrTargetCents,
    mrrByWeek,
    collected,
    reserveCents,
    pipelineCents,
    coreMonthlyCents: core?.monthly_cents ?? null,
    weeksLeft: planState.set ? Math.max(0, (PLAN_DAYS - planState.day) / 7) : null,
  };

  // Today: the most urgent next actions, dated first (oldest due first).
  const dueState = (due: string | null): TodayItem["dueState"] => (!due ? null : due.slice(0, 10) < today ? "overdue" : due.slice(0, 10) === today ? "today" : null);
  const todayItems: TodayItem[] = cards
    .filter((c) => c.next_action && c.stage !== "lost" && c.stage !== "parked")
    .sort((a, b) => (a.next_action_due ?? "9999").localeCompare(b.next_action_due ?? "9999"))
    .map((c) => ({ id: c.id, slug: c.slug, name: c.business_name, action: c.next_action!, due: c.next_action_due, dueState: dueState(c.next_action_due), holder: c.holder?.name ?? null }));
  const goals: DailyGoal[] = (dailyQ.data ?? []).filter((g) => g.user_id === me?.id).map((g) => ({ id: g.id, text: g.text, done: g.done }));
  const edits = editsQ.data ?? [];
  // Edit requests have a 48h SLA; show the ones within 12h of it (or past it).
  const editSla: EditSla[] = edits
    .map((e) => ({ e, left: (Date.parse(e.due_at) - now) / HOUR }))
    .filter(({ left }) => left <= 12)
    .map(({ e, left }) => ({ id: e.id, slug: byId.get(e.client_id)?.slug ?? "", name: byId.get(e.client_id)?.business_name ?? "Client", request: e.request, dueAt: e.due_at, hoursLeft: left }));

  // Pipeline: count, stale cards and value per stage.
  const pipeline: PipelineStage[] = FUNNEL.map((stage) => {
    const inStage = cards.filter((c) => c.stage === stage);
    return {
      stage,
      label: STAGE_LABEL[stage],
      count: inStage.length,
      stale: inStage.filter((c) => daysSince(c.stage_changed_at, now) > STALE_DAYS).length,
      valueCents: inStage.reduce((n, c) => n + (c.package?.build_cents ?? 0), 0),
    };
  });

  // Outreach: this week's goals_weekly rows, summed across partners and per partner.
  const weekly = weeklyQ.data ?? [];
  const outreach: OutreachMetric[] | null = weekly.length
    ? OUTREACH.map(([metric, label]) => {
        const rows = weekly.filter((r) => r.metric === metric);
        return {
          metric,
          label,
          actual: rows.reduce((n, r) => n + r.actual, 0),
          target: rows.reduce((n, r) => n + r.target, 0),
          byUser: rows.map((r) => ({ userId: r.user_id, name: names.get(r.user_id) ?? "Partner", actual: r.actual, target: r.target })),
        };
      })
    : null;

  // Sites, checklists, alerts.
  const sites = sitesQ.data ?? [];
  const items = itemsQ.data ?? [];
  const alerts = alertsQ.data ?? [];
  const alertsByClient = new Map<string, typeof alerts>();
  for (const a of alerts) if (a.client_id) alertsByClient.set(a.client_id, [...(alertsByClient.get(a.client_id) ?? []), a]);
  const checklistOf = (clientId: string) => {
    const siteIds = new Set(sites.filter((s) => s.client_id === clientId).map((s) => s.id));
    const mine = items.filter((i) => siteIds.has(i.site_id));
    if (!mine.length) return null;
    const stageNos = [...new Set(mine.map((i) => i.stage_no))].sort((a, b) => a - b);
    return {
      pct: mine.filter((i) => i.done).length / mine.length,
      stages: stageNos.map((n) => {
        const inStage = mine.filter((i) => i.stage_no === n);
        return inStage.filter((i) => i.done).length / inStage.length;
      }),
    };
  };
  const builds: BuildRow[] = cards
    .filter((c) => c.stage === "won" || c.stage === "building")
    .map((c) => {
      const cl = checklistOf(c.id);
      return { id: c.id, slug: c.slug, name: c.business_name, stage: c.stage, checklistPct: cl?.pct ?? null, stages: cl?.stages ?? null, deposit: c.deposit_status as DepositStatus };
    })
    // Riskiest first: unpaid deposit, then least progress.
    .sort((a, b) => Number(a.deposit === "paid") - Number(b.deposit === "paid") || (a.checklistPct ?? 0) - (b.checklistPct ?? 0));

  const liveIds = new Set(cards.filter((c) => c.stage === "live").map((c) => c.id));
  const health: HealthRow[] = sites
    .filter((s) => s.kind === "production" && liveIds.has(s.client_id))
    .map((s) => ({
      siteId: s.id,
      clientId: s.client_id,
      slug: byId.get(s.client_id)?.slug ?? "",
      name: byId.get(s.client_id)?.business_name ?? "Client",
      domain: s.domain,
      uptimePct: s.uptime_pct_30d,
      uptimeStatus: s.uptime_status,
      lastDeployAt: s.last_deploy_at,
      lastDeployStatus: s.last_deploy_status,
      pagespeed: s.pagespeed_mobile,
      edits: edits.filter((e) => e.site_id === s.id || (!e.site_id && e.client_id === s.client_id)).map((e) => ({ id: e.id, dueAt: e.due_at })),
      alerts: (alertsByClient.get(s.client_id) ?? []).map((a) => ({ severity: a.severity, message: a.message })),
    }));

  // Activity.
  const clientNames = new Map(cards.map((c) => [c.id, c.business_name]));
  const activity: ActivityRow[] = (activityQ.data ?? []).map((a) => ({ id: a.id, kind: a.kind, payload: a.payload, actor: a.actor, at: a.at, clientId: a.client_id, clientName: a.client_id ? (clientNames.get(a.client_id) ?? null) : null }));
  const touched = new Map<string, string>();
  for (const t of touchedQ.data ?? []) if (t.client_id && !touched.has(t.client_id)) touched.set(t.client_id, t.at);

  // The scene: every client except Lost, with only the values that have a row behind them.
  const clients: SceneClient[] = cards
    .filter((c) => c.stage !== "lost")
    .map((c) => {
      const cl = c.stage === "won" || c.stage === "building" ? checklistOf(c.id) : null;
      const site = sites.find((s) => s.client_id === c.id && s.kind === "production");
      const worst = (alertsByClient.get(c.id) ?? []).reduce<"warn" | "danger" | null>((w, a) => (a.severity === "critical" ? "danger" : a.severity === "warn" && w !== "danger" ? "warn" : w), null);
      const sub = subByClient.get(c.id);
      return {
        id: c.id,
        slug: c.slug,
        name: c.business_name,
        stage: c.stage,
        nextAction: c.next_action,
        nextDue: c.next_action_due,
        due: c.stage === "parked" ? null : dueState(c.next_action_due),
        monthlyCents: sub ?? c.package?.monthly_cents ?? null,
        buildCents: c.package?.build_cents ?? null,
        valueSource: sub != null ? "subscription" : c.package ? "package" : null,
        packageName: c.package?.name ?? null,
        checklistPct: cl?.pct ?? null,
        uptimePct: site?.uptime_pct_30d ?? null,
        alert: worst,
        touchedAt: touched.get(c.id) ?? null,
      };
    });

  // Gate criteria of the current phase, each from the rows that record it; the rest say "No data yet".
  const activeClients = cards.filter((c) => ACTIVE.includes(c.stage)).length;
  const gateValue = (metric: string): { value: number | null; source: string } => {
    switch (metric) {
      case "active_clients":
        return { value: activeClients, source: "clients in Won, Building or Live" };
      case "clients_paying":
        return { value: subs.length ? new Set(activeSubs.map((x) => x.client_id).filter(Boolean)).size : null, source: "clients with an active subscription" };
      case "collected_cents":
        return { value: collectedAllCents, source: "payments, all time" };
      case "mrr_cents":
        return { value: mrrCents, source: "active subscriptions" };
      case "demo_sites_live":
        return { value: sites.filter((x) => x.kind === "demo" && x.status === "active" && (x.prod_url || x.preview_url || x.domain)).length, source: "demo sites with a live URL" };
      default:
        return { value: null, source: metric === "manual" ? "ticked by hand in Goals (M5)" : "not recorded yet" };
    }
  };
  const currentPhase = planState.set && planState.current != null ? planState.phases[planState.current] : null;
  const gateChecks: GateCheck[] = (currentPhase?.gate ?? []).map((g) => {
    const { value, source } = gateValue(g.metric);
    return { key: g.key, label: g.label, metric: g.metric, target: g.target, value, met: value == null ? null : value >= g.target, source };
  });

  const ring: RingState[] = planState.set
    ? planState.phases.map((p, k) => (planState.day > p.end_day ? "done" : k === planState.current ? "current" : "future"))
    : ["future", "future", "future"];
  const gates = phases.length ? phases.map((p) => p.end_day / PLAN_DAYS) : [1 / 3, 2 / 3, 1];
  const todayFrac = planState.set && planState.day >= 1 && planState.day <= PLAN_DAYS ? planState.day / PLAN_DAYS : null;
  const metric = (m: string) => outreach?.find((o) => o.metric === m)?.actual ?? 0;

  const scene: SceneData = {
    clients,
    mrrCents,
    mrrTargetCents,
    ring,
    gates,
    today: todayFrac,
    activityToday: todayCountQ.count ?? 0,
    latestActivityAt: activity[0]?.at ?? null,
    alertHigh: alerts.some((a) => a.severity === "critical"),
    dormant: !planState.set || clients.length === 0,
    outreach: outreach ? { doors: metric("doors"), conversations: metric("conversations"), sitdowns: metric("sitdowns") } : null,
  };

  return {
    /** The moment these rows were read, for "5 h left" and "2 d ago" (components must not read the clock). */
    now,
    scene,
    plan: planState,
    activeClients,
    gateChecks,
    hasClients: cards.length > 0,
    revenue,
    today: { items: todayItems.slice(0, 7), all: todayItems, goals, editSla, signedIn: !!me },
    pipeline,
    outreach,
    outreachDefaults: Object.fromEntries(OUTREACH.map(([m]) => [m, num(weeklyDefaults[m])])) as Record<string, number | null>,
    members: members.map((m) => ({ id: m.id, name: m.name })),
    builds,
    health,
    activity,
    names: Object.fromEntries(names) as Record<string, string>,
    clientNames: Object.fromEntries(cards.map((c) => [c.id, c.business_name])) as Record<string, string>,
  };
}

export type CommandCenterData = Awaited<ReturnType<typeof getCommandCenter>>;
