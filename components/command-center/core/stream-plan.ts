import { SCENE } from "../palette";
import type { SceneClient } from "../scene-data";

/**
 * Which clients carry a value stream into the core, and how (A8). Pure, so it is unit-tested: one stream per
 * client at sit-down/proposal, won/building or live; none for prospects, parked or lost. Speed is in path lengths
 * per second and scales with the client's value against the largest in its group.
 */

/** 0: comet (bright head + 3-particle tail), 1: plain, 2: dashed bursts of 3. */
export type StreamKind = 0 | 1 | 2;
export type StreamPlan = { client: SceneClient; count: number; kind: StreamKind; color: string; level: number; speed: number };

const cents = (v: number | null) => v ?? 0;

/** One stream per client that is live, won/building or at sit-down/proposal; the rest get none. */
export function streamsFor(clients: SceneClient[]): StreamPlan[] {
  const live = clients.filter((c) => c.stage === "live");
  const build = clients.filter((c) => c.stage === "won" || c.stage === "building");
  const near = clients.filter((c) => c.stage === "sitdown_booked" || c.stage === "proposal_sent");
  const max = (list: SceneClient[], f: (c: SceneClient) => number) => Math.max(0, ...list.map(f));
  const maxMonthly = max(live, (c) => cents(c.monthlyCents));
  const maxBuild = max(build, (c) => cents(c.buildCents));
  const maxProposed = max(near, (c) => cents(c.buildCents));
  const ratio = (v: number, m: number) => (m > 0 ? v / m : 0);
  return [
    ...live.map((c) => ({
      client: c,
      // 24 + 4 per €50 a month, at most 64; rounded to whole comets of 4.
      count: Math.min(64, Math.round((24 + 4 * Math.floor(cents(c.monthlyCents) / 5000)) / 4) * 4),
      kind: 0 as StreamKind,
      color: SCENE.gold,
      level: 1,
      speed: 0.08 + 0.32 * ratio(cents(c.monthlyCents), maxMonthly),
    })),
    ...build.map((c) => ({ client: c, count: 16, kind: 1 as StreamKind, color: SCENE.amber, level: 0.8, speed: 0.06 + 0.2 * ratio(cents(c.buildCents), maxBuild) })),
    ...near.map((c) => ({ client: c, count: 9, kind: 2 as StreamKind, color: SCENE.amber, level: 0.45, speed: 0.04 + 0.12 * ratio(cents(c.buildCents), maxProposed) })),
  ];
}

