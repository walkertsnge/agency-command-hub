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
