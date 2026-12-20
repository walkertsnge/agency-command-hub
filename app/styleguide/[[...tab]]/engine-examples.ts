import type { SceneData } from "@/components/command-center/scene-data";
import type { LiveActivity } from "@/components/command-center/use-activity";
import type { AlertRow, BuildRow, CommandCenterData, GateCheck, HealthRow, OutreachMetric, PipelineStage, PlanState, RankHistory, Revenue } from "@/lib/command-center";
import type { TodayItem } from "@/lib/next-steps";
import { rankState, type Rank } from "@/lib/ranks";
import { STAGE_LABEL, type Stage } from "@/lib/pipeline";

/*
 * Example data for the styleguide's panels only: generic names, package prices and made-up counts, so every state
 * of every panel can be reviewed without signing in. Never imported by the Command Center.
 */

const NOW = Date.parse("2026-12-14T10:00:00Z");
const iso = (hoursFromNow: number) => new Date(NOW + hoursFromNow * 3_600_000).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const EXAMPLE_NOW = NOW;

export const EXAMPLE_PLAN: PlanState = {
  set: true,
  startDate: "2026-11-23",
  day: 22,
  days: 90,
  current: 0,
  progress: 22 / 24,
  phases: [
    { key: "p1", name: "Prove the offer", start_day: 1, end_day: 24, focus: "", gate: [] },
    { key: "p2", name: "Build the engine", start_day: 25, end_day: 60, focus: "", gate: [] },
    { key: "p3", name: "Compound", start_day: 61, end_day: 90, focus: "", gate: [] },
  ],
};

export const EXAMPLE_GATES: GateCheck[] = [
  { key: "g1", label: "5 demo sites live", metric: "demo_sites_live", target: 5, value: 5, met: true, source: "example" },
  { key: "g2", label: "3 clients paying", metric: "clients_paying", target: 3, value: 1, met: false, source: "example" },
  { key: "g3", label: "Agreement signed", metric: "manual", target: 1, value: null, met: null, source: "example" },
];

/** The real ladder (public.ranks), so every badge can be reviewed. */
export const EXAMPLE_RANKS: Rank[] = [
  ["Bronze", 99, 198, 297],
  ["Silver", 445, 595, 740],
  ["Gold", 890, 1040, 1340],
  ["Platinum", 1650, 2000, 2400],
  ["Diamond", 2900, 3500, 4200],
  ["Champion", 5000, 5900, 6900],
  ["Master", 8000, 9250, 10500],
  ["Grand Master", 12000, 13500, 15000],
  ["Legend", 17000, 19000, 21500],
  ["The Chosen Ones", 25000],
].flatMap(([name, ...eur], tier) => eur.map((e, k) => ({ position: tier * 3 + k + 1, tier, name: String(name), level: eur.length > 1 ? k + 1 : null, mrr_cents: Number(e) * 100 })));

export const EXAMPLE_REVENUE: Revenue = {
  mrrCents: 29800,
  rank: rankState(EXAMPLE_RANKS, 29800),
  mrrByWeek: [0, 9900, 9900, 29800],
  collected: { buildCents: 149000, retainerCents: 29800 },
  collectedToDate: { buildCents: 228000, retainerCents: 39700 },
  reserveCents: 73300,
  pipelineCents: 377000,
  activeClients: 4,
  coreMonthlyCents: 14900,
  lastWeek: { mrrCents: 9900, collectedCents: 88900, reserveCents: 36400, pipelineCents: 298000, activeClients: 3 },
};

export const EXAMPLE_ALERTS: AlertRow[] = [
  { id: id(301), rule: "edit_request", severity: "critical", message: "Example client 11: edit request is past 48 hours", link: null, clientId: id(11), createdAt: iso(-3) },
  { id: id(302), rule: "follow_up_due", severity: "warn", message: "Example client 6: follow-up was due yesterday", link: null, clientId: id(6), createdAt: iso(-20) },
  { id: id(303), rule: "plan_gate", severity: "info", message: "Gate 1 is in 2 days: 2 of 3 criteria open", link: null, clientId: null, createdAt: iso(-30) },
];
const EXAMPLE_HISTORY: RankHistory = { best: EXAMPLE_RANKS[2], last: null };

export const EXAMPLE_REVENUE_EMPTY: Revenue = {
  ...EXAMPLE_REVENUE,
  mrrCents: null,
  rank: rankState(EXAMPLE_RANKS, 0),
  mrrByWeek: [],
  collected: null,
  collectedToDate: null,
  reserveCents: null,
  pipelineCents: 0,
  activeClients: 0,
  lastWeek: { mrrCents: null, collectedCents: null, reserveCents: null, pipelineCents: 0, activeClients: 0 },
};

const step = (n: number, kind: TodayItem["kind"], action: string, due: string, dueState: TodayItem["dueState"], holder: string): TodayItem => ({
  key: `${kind}:${n}`,
  kind,
  id: id(n),
  refId: id(n),
  slug: `example-${n}`,
  name: `Example client ${n}`,
  action,
  due,
  dueState,
  holder,
  href: "/styleguide",
  oneClick: kind !== "report",
});

export const EXAMPLE_TODAY: CommandCenterData["today"] = {
  signedIn: true,
  goals: [
    { id: id(101), text: "Walk 20 doors on the high street", done: true },
    { id: id(102), text: "Send two proposals", done: false },
  ],
  items: [
    step(11, "edit", "Edit: Swap the hero photo", iso(5), "today", "Partner One"),
    step(6, "action", "Confirm the sit-down time", iso(-30), "overdue", "Partner One"),
    step(7, "action", "Send the proposal", iso(4), "today", "Partner Two"),
    step(9, "report", "Write the monthly report", iso(1), "today", "Partner Two"),
    step(4, "action", "Follow-up touch 2 of 3", iso(50), null, "Partner One"),
  ],
  all: [],
};
EXAMPLE_TODAY.all = EXAMPLE_TODAY.items;

const counts: [Stage, number, number][] = [
  ["lead", 14, 0],
  ["demo_built", 6, 1],
  ["contacted", 5, 0],
  ["sitdown_booked", 2, 0],
  ["proposal_sent", 2, 1],
  ["won", 1, 0],
  ["building", 1, 0],
  ["live", 2, 0],
];
export const EXAMPLE_PIPELINE: PipelineStage[] = counts.map(([stage, count, stale]) => ({
  stage,
  label: STAGE_LABEL[stage],
  count,
  stale,
  valueCents: stage === "sitdown_booked" || stage === "proposal_sent" ? count * 94250 : 0,
}));

const two = (label: string, metric: string, a: [number, number], b: [number, number]): OutreachMetric => ({
  metric,
  label,
  actual: a[0] + b[0],
  target: a[1] + b[1],
  byUser: [
    { userId: id(901), name: "Partner One", actual: a[0], target: a[1] },
    { userId: id(902), name: "Partner Two", actual: b[0], target: b[1] },
  ],
});
export const EXAMPLE_OUTREACH: OutreachMetric[] = [
  two("Doors", "doors", [34, 50], [27, 50]),
  two("Demo sites", "demo_sites", [2, 3], [1, 2]),
  two("Conversations", "conversations", [9, 12], [7, 13]),
  two("Sit-downs", "sitdowns", [2, 4], [1, 4]),
  two("Deals", "deals_closed", [0, 1], [1, 0]),
];

export const EXAMPLE_BUILDS: BuildRow[] = [
  { id: id(8), slug: "example-8", name: "Example client 8", stage: "won", checklistPct: 0.08, stages: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], deposit: "requested" },
  {
    id: id(9),
    slug: "example-9",
    name: "Example client 9",
    stage: "building",
    checklistPct: 0.62,
    stages: [1, 1, 1, 1, 1, 1, 0.5, 0.25, 0, 0, 0],
    deposit: "paid",
  },
];

export const EXAMPLE_HEALTH: HealthRow[] = [
  {
    siteId: id(301),
    clientId: id(10),
    slug: "example-10",
    name: "Example client 10",
    domain: "example.es",
    uptimePct: 99.98,
    uptimeStatus: "up",
    lastDeployAt: iso(-52),
    lastDeployStatus: "success",
    pagespeed: 96,
    edits: [],
    alerts: [],
  },
  {
    siteId: id(302),
    clientId: id(11),
    slug: "example-11",
    name: "Example client 11",
    domain: "example.com",
    uptimePct: 99.4,
    uptimeStatus: "up",
    lastDeployAt: iso(-3),
    lastDeployStatus: "success",
    pagespeed: 81,
    edits: [{ id: id(201), dueAt: iso(5) }],
    alerts: [{ severity: "warn", message: "SSL certificate renews in 9 days" }],
  },
];

export const EXAMPLE_ACTIVITY: LiveActivity[] = [
  {
    id: id(401),
    kind: "stage_change",
    payload: { from: "proposal_sent", to: "won" },
    actor: null,
    at: iso(-1),
    clientId: id(8),
    clientName: "Example client 8",
  },
  { id: id(402), kind: "touch", payload: { channel: "in_person" }, actor: null, at: iso(-2), clientId: id(4), clientName: "Example client 4" },
  {
    id: id(403),
    kind: "next_action_done",
    payload: { action: "Send the demo link" },
    actor: null,
    at: iso(-4),
    clientId: id(2),
    clientName: "Example client 2",
  },
  { id: id(404), kind: "client_created", payload: { stage: "lead" }, actor: null, at: iso(-6), clientId: id(1), clientName: "Example client 1" },
];

// The engine demo's clients: the same example clients the panels above list, so rows and nodes line up.
const EXAMPLE_STAGES = [
  "lead",
  "lead",
  "demo_built",
  "contacted",
  "contacted",
  "sitdown_booked",
  "proposal_sent",
  "won",
  "building",
  "live",
  "live",
  "proposal_sent",
  "parked",
] as const;
const TOUCHED: Record<number, number> = { 0: -6, 1: -4, 3: -2, 7: -1 };
export const EXAMPLE_SCENE: SceneData = {
  clients: EXAMPLE_STAGES.map((stage, i) => ({
    id: id(i + 1),
    slug: `example-${i + 1}`,
    name: `Example client ${i + 1}`,
    stage,
    nextAction: "Example next action",
    nextDue: null,
    due: i === 5 ? "overdue" : i === 6 ? "today" : null,
    monthlyCents: i % 2 ? 14900 : 9900,
    buildCents: i % 2 ? 149000 : 79000,
    valueSource: "package",
    packageName: i % 2 ? "Core" : "Launch",
    checklistPct: stage === "building" ? 0.62 : stage === "won" ? 0.08 : null,
    uptimePct: i === 9 ? 99.98 : i === 10 ? 99.4 : null,
    alert: i === 10 ? "warn" : null,
    touchedAt: i in TOUCHED ? iso(TOUCHED[i]) : null,
  })),
  mrrCents: 29800,
  rankProgress: EXAMPLE_REVENUE.rank.progress,
  ring: ["current", "future", "future"],
  gates: [24 / 90, 60 / 90, 1],
  today: 22 / 90,
  activityToday: 4,
  latestActivityAt: null,
  alertHigh: false,
  dormant: false,
  outreach: { doors: 61, conversations: 16, sitdowns: 3 },
};

/** Everything the focus sheet needs, assembled from the examples above. */
export const EXAMPLE_CC: CommandCenterData = {
  now: NOW,
  scene: EXAMPLE_SCENE,
  plan: EXAMPLE_PLAN,
  rankHistory: EXAMPLE_HISTORY,
  ranks: EXAMPLE_RANKS,
  alerts: EXAMPLE_ALERTS,
  gateChecks: EXAMPLE_GATES,
  hasClients: true,
  revenue: EXAMPLE_REVENUE,
  today: EXAMPLE_TODAY,
  pipeline: EXAMPLE_PIPELINE,
  outreach: EXAMPLE_OUTREACH,
  outreachDefaults: {},
  members: [
    { id: id(901), name: "Partner One" },
    { id: id(902), name: "Partner Two" },
  ],
  builds: EXAMPLE_BUILDS,
  health: EXAMPLE_HEALTH,
  activity: EXAMPLE_ACTIVITY,
  names: { [id(901)]: "Partner One", [id(902)]: "Partner Two" },
  clientNames: Object.fromEntries(EXAMPLE_SCENE.clients.map((c) => [c.id, c.name])),
};
