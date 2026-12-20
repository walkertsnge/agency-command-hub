// The 90-day plan (spec section 9): day number and phase, counted in Europe/Madrid.

export type PlanGate = { key: string; label: string; metric: string; target: number };
export type PlanPhase = { key: string; name: string; start_day: number; end_day: number; focus: string; gate: PlanGate[] };

export const PLAN_DAYS = 90;
const DAY = 86_400_000;

/** Today's date in Madrid as YYYY-MM-DD. */
export function madridDate(now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Day 1 is the start date. Before it, 0 or less; after day 90, more than 90. */
export function planDay(startDate: string, now = Date.now()) {
  const start = Date.UTC(+startDate.slice(0, 4), +startDate.slice(5, 7) - 1, +startDate.slice(8, 10));
  const today = madridDate(now);
  const t = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  return Math.round((t - start) / DAY) + 1;
}

/** Index of the phase that contains `day`, or null outside the plan. */
export function phaseIndex(phases: PlanPhase[], day: number) {
  const i = phases.findIndex((p) => day >= p.start_day && day <= p.end_day);
  return i === -1 ? null : i;
}

/** The plan's last day: 90 unless a phase was extended. */
export function planLength(phases: PlanPhase[]) {
  return phases.reduce((n, p) => Math.max(n, p.end_day), 0) || PLAN_DAYS;
}

/**
 * The phase to work on: the first one whose days are not over or whose gate is not met, so a gate that slips holds
 * the plan there instead of letting the next phase start. Null before day 1 and once every gate is met.
 */
export function phaseInPlay(phases: PlanPhase[], day: number, metGates: ReadonlySet<string>) {
  if (day < 1) return null;
  const i = phases.findIndex((p) => day <= p.end_day || p.gate.some((g) => !metGates.has(g.key)));
  return i === -1 ? null : i;
}

/** Gives phase `index` more days; the phases after it move by the same amount. */
export function extendPhase(phases: PlanPhase[], index: number, days: number): PlanPhase[] {
  return phases.map((p, i) => (i < index ? p : { ...p, start_day: i === index ? p.start_day : p.start_day + days, end_day: p.end_day + days }));
}

/** 0–1 progress through the phase that contains `day`. */
export function phaseProgress(phase: PlanPhase, day: number) {
  const len = phase.end_day - phase.start_day + 1;
  return Math.min(1, Math.max(0, (day - phase.start_day + 1) / len));
}

/** Narrow the plan.phases JSON column; anything malformed is dropped rather than guessed. */
export function parsePhases(json: unknown): PlanPhase[] {
  if (!Array.isArray(json)) return [];
  return json.filter(
    (p): p is PlanPhase =>
      !!p && typeof p === "object" && typeof p.name === "string" && Number.isInteger(p.start_day) && Number.isInteger(p.end_day) && Array.isArray(p.gate),
  );
}

/** Minutes Madrid is ahead of UTC at `now` (60 in winter, 120 in summer). */
function madridOffsetMinutes(now: number) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now);
  const n = (t: string) => +parts.find((p) => p.type === t)!.value;
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - Math.floor(now / 1000) * 1000) / 60_000);
}

/** 00:00 today in Madrid, as an ISO instant (for "since midnight" queries). */
export function madridMidnightIso(now = Date.now()) {
  const d = madridDate(now);
  const utcMidnight = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return new Date(utcMidnight - madridOffsetMinutes(utcMidnight + 12 * 3_600_000) * 60_000).toISOString();
}

/** Monday of this week in Madrid, YYYY-MM-DD (goals_weekly.week_start). */
export function madridWeekStart(now = Date.now()) {
  const d = madridDate(now);
  const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Monday 0
  return new Date(t - dow * DAY).toISOString().slice(0, 10);
}
