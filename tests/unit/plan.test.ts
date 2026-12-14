import { describe, expect, it } from "vitest";
import { madridDate, madridMidnightIso, madridWeekStart, parsePhases, phaseIndex, phaseProgress, planDay, type PlanPhase } from "@/lib/plan";

const phases: PlanPhase[] = [
  { key: "a", name: "Foundation", start_day: 1, end_day: 14, focus: "", gate: [] },
  { key: "b", name: "First three clients", start_day: 15, end_day: 45, focus: "", gate: [] },
  { key: "c", name: "Scale to ten", start_day: 46, end_day: 90, focus: "", gate: [] },
];

describe("plan", () => {
  it("counts days in Madrid, not UTC", () => {
    // 23:30 UTC on 13 Dec is 00:30 on 14 Dec in Madrid.
    const now = Date.UTC(2026, 11, 13, 23, 30);
    expect(madridDate(now)).toBe("2026-12-14");
    expect(planDay("2026-12-14", now)).toBe(1);
    expect(planDay("2026-11-22", now)).toBe(23);
    expect(planDay("2026-12-20", now)).toBe(-5);
  });

  it("finds the phase and progress through it", () => {
    expect(phaseIndex(phases, 1)).toBe(0);
    expect(phaseIndex(phases, 15)).toBe(1);
    expect(phaseIndex(phases, 90)).toBe(2);
    expect(phaseIndex(phases, 91)).toBeNull();
    expect(phaseProgress(phases[1], 15)).toBeCloseTo(1 / 31);
    expect(phaseProgress(phases[1], 45)).toBe(1);
  });

  it("drops malformed phases", () => {
    expect(parsePhases(null)).toEqual([]);
    expect(parsePhases([{ name: "x" }, phases[0]])).toEqual([phases[0]]);
  });
});

describe("Madrid day and week boundaries", () => {
  it("midnight is 23:00 UTC in winter and 22:00 UTC in summer", () => {
    expect(madridMidnightIso(Date.UTC(2026, 11, 14, 10))).toBe("2026-12-13T23:00:00.000Z");
    expect(madridMidnightIso(Date.UTC(2026, 6, 14, 10))).toBe("2026-07-13T22:00:00.000Z");
  });
  it("just after midnight Madrid is already the next day", () => {
    expect(madridMidnightIso(Date.UTC(2026, 11, 14, 23, 30))).toBe("2026-12-14T23:00:00.000Z");
  });
  it("the week starts on Monday", () => {
    expect(madridWeekStart(Date.UTC(2026, 11, 14, 10))).toBe("2026-12-14"); // a Monday
    expect(madridWeekStart(Date.UTC(2026, 11, 20, 10))).toBe("2026-12-14"); // Sunday
  });
});
