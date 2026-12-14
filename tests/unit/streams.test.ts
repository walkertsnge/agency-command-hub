import { describe, expect, it } from "vitest";
import { streamsFor } from "@/components/command-center/core/stream-plan";
import type { SceneClient } from "@/components/command-center/scene-data";

const client = (id: string, stage: SceneClient["stage"], monthlyCents: number | null, buildCents: number | null): SceneClient => ({
  id,
  slug: id,
  name: id,
  stage,
  nextAction: null,
  nextDue: null,
  due: null,
  monthlyCents,
  buildCents,
  valueSource: "package",
  packageName: null,
  checklistPct: null,
  uptimePct: null,
  alert: null,
  touchedAt: null,
});

describe("value streams (A8)", () => {
  const clients = [
    client("lead", "lead", 9900, 79000),
    client("demo", "demo_built", 9900, 79000),
    client("contacted", "contacted", 9900, 79000),
    client("parked", "parked", 9900, 79000),
    client("lost", "lost", 9900, 79000),
    client("sitdown", "sitdown_booked", 9900, 79000),
    client("proposal", "proposal_sent", 14900, 149000),
    client("won", "won", 9900, 79000),
    client("building", "building", 14900, 149000),
    client("live-launch", "live", 9900, 79000),
    client("live-core", "live", 14900, 149000),
  ];
  const streams = streamsFor(clients);
  const by = (id: string) => streams.find((s) => s.client.id === id)!;

  it("draws one stream per non-prospect client and none for prospects, parked or lost", () => {
    expect(streams.map((s) => s.client.id).sort()).toEqual(["building", "live-core", "live-launch", "proposal", "sitdown", "won"]);
  });

  it("runs faster for more value: Core outpaces Launch in every group", () => {
    expect(by("live-core").speed).toBeCloseTo(0.4);
    expect(by("live-launch").speed).toBeCloseTo(0.08 + 0.32 * (9900 / 14900));
    expect(by("building").speed).toBeGreaterThan(by("won").speed);
    expect(by("proposal").speed).toBeGreaterThan(by("sitdown").speed);
  });

  it("sizes live streams at 24 + 4 per €50 a month (max 64), gold; others amber and dimmer", () => {
    expect(by("live-launch").count).toBe(24 + 4 * 1);
    expect(by("live-core").count).toBe(24 + 4 * 2);
    expect(by("live-core").kind).toBe(0);
    expect(by("won").count).toBe(16);
    expect(by("won").level).toBeLessThan(1);
    expect(by("sitdown").kind).toBe(2);
    expect(by("sitdown").level).toBe(0.45);
  });

  it("caps a large retainer at 64 particles and draws nothing with no clients", () => {
    expect(streamsFor([client("big", "live", 200000, null)])[0].count).toBe(64);
    expect(streamsFor([])).toEqual([]);
  });
});
