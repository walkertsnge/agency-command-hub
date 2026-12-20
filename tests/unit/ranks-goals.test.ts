import { describe, expect, it } from "vitest";
import { dailyStreak, isReviewTime } from "@/lib/goals";
import { extendPhase, phaseInPlay, planLength, type PlanPhase } from "@/lib/plan";
import { badgeSrc, clientsToGo, rankName, rankState, tiers, type Rank } from "@/lib/ranks";
import { stagesAt } from "@/lib/history";

const ladder: Rank[] = [
  { position: 1, tier: 0, name: "Bronze", level: 1, mrr_cents: 9_900 },
  { position: 2, tier: 0, name: "Bronze", level: 2, mrr_cents: 19_800 },
  { position: 3, tier: 9, name: "The Chosen Ones", level: null, mrr_cents: 2_500_000 },
];

describe("ranks", () => {
  it("starts unranked and shows the way to the first badge", () => {
    expect(rankState(ladder, 0)).toMatchObject({ current: null, next: ladder[0], progress: 0, toGoCents: 9_900 });
    expect(rankName(null)).toBe("Unranked");
  });

  it("reaches a rank exactly at its threshold and measures progress between two ranks", () => {
    expect(rankState(ladder, 9_900)).toMatchObject({ current: ladder[0], progress: 0 });
    const s = rankState(ladder, 14_850);
    expect(s.progress).toBeCloseTo(0.5);
    expect(s.toGoCents).toBe(4_950);
    // Dropping below the threshold drops the rank.
    expect(rankState(ladder, 9_899).current).toBeNull();
  });

  it("is complete at the top", () => {
    expect(rankState(ladder, 3_000_000)).toMatchObject({ current: ladder[2], next: null, progress: 1, toGoCents: 0 });
    expect(rankName(ladder[2])).toBe("The Chosen Ones");
  });

  it("groups the ladder by tier and names the badge files", () => {
    expect(tiers(ladder).map((t) => t.ranks.length)).toEqual([2, 1]);
    expect(badgeSrc(1)).toBe("/ranks/01.webp");
    expect(badgeSrc(28, true)).toBe("/ranks/28-s.webp");
  });

  it("says how many clients close the gap", () => {
    expect(clientsToGo(4_900, 14_900)).toBe(1);
    expect(clientsToGo(14_901, 14_900)).toBe(2);
    expect(clientsToGo(0, 14_900)).toBeNull();
    expect(clientsToGo(100, 0)).toBeNull();
  });
});

describe("daily streak", () => {
  const all = (date: string, done = true) => [{ date, done }, { date, done }];
  // 2027-03-08 is a Monday.
  it("counts complete days back from today and skips quiet weekends", () => {
    const goals = [...all("2027-03-04"), ...all("2027-03-05"), ...all("2027-03-06", false), ...all("2027-03-08"), ...all("2027-03-09")];
    expect(dailyStreak(goals, "2027-03-09")).toBe(4);
  });
  it("does not break while today is unfinished, and breaks on a weekday with a goal left open", () => {
    expect(dailyStreak([...all("2027-03-08"), ...all("2027-03-09", false)], "2027-03-09")).toBe(1);
    expect(dailyStreak([...all("2027-03-08"), { date: "2027-03-09", done: true }, { date: "2027-03-09", done: false }, ...all("2027-03-10")], "2027-03-10")).toBe(1);
    expect(dailyStreak([], "2027-03-10")).toBe(0);
  });
  it("asks for the weekly review from Friday to Sunday", () => {
    expect(["2027-03-11", "2027-03-12", "2027-03-14", "2027-03-15"].map(isReviewTime)).toEqual([false, true, true, false]);
  });
});

describe("plan phases that slip", () => {
  const gate = (key: string) => [{ key, label: key, metric: "manual", target: 1 }];
  const phases: PlanPhase[] = [
    { key: "a", name: "A", start_day: 1, end_day: 14, focus: "", gate: gate("ga") },
    { key: "b", name: "B", start_day: 15, end_day: 45, focus: "", gate: gate("gb") },
    { key: "c", name: "C", start_day: 46, end_day: 90, focus: "", gate: gate("gc") },
  ];
  it("keeps the phase in play until its days are over and its gate is met", () => {
    expect(phaseInPlay(phases, 0, new Set())).toBeNull();
    expect(phaseInPlay(phases, 10, new Set(["ga"]))).toBe(0);
    expect(phaseInPlay(phases, 20, new Set())).toBe(0);
    expect(phaseInPlay(phases, 20, new Set(["ga"]))).toBe(1);
    expect(phaseInPlay(phases, 95, new Set(["ga", "gb", "gc"]))).toBeNull();
  });
  it("extending a phase moves the later ones with it", () => {
    const longer = extendPhase(phases, 0, 7);
    expect(longer.map((p) => [p.start_day, p.end_day])).toEqual([[1, 21], [22, 52], [53, 97]]);
    expect(planLength(longer)).toBe(97);
    expect(planLength([])).toBe(90);
  });
});

describe("stages a week ago", () => {
  it("rolls each client back through its moves", () => {
    const cards = [
      { id: "a", stage: "live", created_at: "2027-01-01T00:00:00Z" },
      { id: "b", stage: "won", created_at: "2027-01-01T00:00:00Z" },
      { id: "new", stage: "lead", created_at: "2027-03-09T00:00:00Z" },
    ];
    const moves = [
      { client_id: "b", at: "2027-03-08T10:00:00Z", payload: { from: "sitdown_booked", to: "proposal_sent" } },
      { client_id: "b", at: "2027-03-09T10:00:00Z", payload: { from: "proposal_sent", to: "won" } },
    ];
    const then = stagesAt(cards, moves, "2027-03-05T00:00:00Z");
    expect([then.get("a"), then.get("b"), then.get("new")]).toEqual(["live", "sitdown_booked", undefined]);
  });
});
