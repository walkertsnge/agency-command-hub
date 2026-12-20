import { engine, type DatasetKey } from "../engine-store";
import type { SceneClient } from "../scene-data";

/**
 * Panel ↔ core link (A10). Hovering a panel keeps its part of the engine at 100% (+40% emissive) and drops
 * everything else to 30%; focusing one drops the rest to 8%. Layers lerp toward these targets: in within
 * 160 ms, back out over 320 ms.
 */
export function emphasisTarget(keys: readonly DatasetKey[]): { opacity: number; boost: number } {
  const { hovered, focused } = engine.get();
  const active = focused ?? hovered;
  if (!active) return { opacity: 1, boost: 1 };
  const mine = keys.includes(active);
  if (focused) return { opacity: mine ? 1 : 0.08, boost: mine ? 1.25 : 1 };
  return { opacity: mine ? 1 : 0.3, boost: mine ? 1.4 : 1 };
}

/** Exponential approach: fast in (~160 ms), slower out (~320 ms). */
export function approach(cur: number, target: number, dt: number) {
  const tau = target > cur ? 0.06 : 0.12;
  return cur + (target - cur) * (1 - Math.exp(-dt / tau));
}

const DAY = 86_400_000;

/** Which datasets a client node belongs to. */
export function clientKeys(c: SceneClient, now = Date.now()): DatasetKey[] {
  const keys: DatasetKey[] = [];
  if (c.stage === "live") keys.push("health", "revenue");
  if (c.stage === "won" || c.stage === "building") keys.push("builds");
  if (c.stage === "sitdown_booked" || c.stage === "proposal_sent") keys.push("pipeline");
  if (c.stage === "lead" || c.stage === "demo_built" || c.stage === "contacted") keys.push("pipeline", "outreach");
  if (c.alert) keys.push("alerts");
  if (c.due) keys.push("today");
  if (c.touchedAt && now - Date.parse(c.touchedAt) < DAY) keys.push("activity");
  return keys;
}
