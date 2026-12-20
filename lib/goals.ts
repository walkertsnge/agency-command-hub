// Goals (spec 6.10): weekly numbers, daily goals and streaks.

export const METRICS = [
  { key: "doors", label: "Doors", one: "door" },
  { key: "conversations", label: "Conversations", one: "conversation" },
  { key: "sitdowns", label: "Sit-downs", one: "sit-down" },
  { key: "demo_sites", label: "Demo sites", one: "demo site" },
  { key: "deals_closed", label: "Deals", one: "deal" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];
export const METRIC_KEYS = METRICS.map((m) => m.key) as [MetricKey, ...MetricKey[]];

const DAY = 86_400_000;
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

/**
 * Days in a row with every daily goal ticked, counting back from today. Today only counts once it is complete (an
 * unfinished today does not break the streak), and a weekend without every goal ticked is skipped, not a break.
 */
export function dailyStreak(goals: { date: string; done: boolean }[], today: string): number {
  const days = new Map<string, boolean>();
  for (const g of goals) days.set(g.date, (days.get(g.date) ?? true) && g.done);
  let streak = days.get(today) ? 1 : 0;
  for (let d = addDays(today, -1); ; d = addDays(d, -1)) {
    if (days.get(d)) streak++;
    else if (!isWeekend(d)) return streak;
  }
}

/** Friday to Sunday: time to look back at the week. */
export const isReviewTime = (today: string) => [5, 6, 0].includes(new Date(`${today}T00:00:00Z`).getUTCDay());

/** Monday of the week `weeks` after (or before) a week's Monday. */
export const shiftWeek = (monday: string, weeks: number) => addDays(monday, weeks * 7);
export { addDays };
