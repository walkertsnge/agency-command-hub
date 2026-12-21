import type { Stage } from "@/lib/pipeline";

/**
 * Mirrors the CSS tokens in app/globals.css: WebGL cannot read CSS variables. Black sun: the names are the roles
 * (amber = active, gold = money/brightest, ember = underglow), the values are white, greys and black.
 */
export const SCENE = {
  bg: "#050505", deep: "#000000", veil: "#0b0b0b", rune: "#6b6b6b",
  rock: "#111111", ground: "#040404",
  amber: "#d9d9d9", gold: "#ffffff", ember: "#4a4a4a",
  ink: "#ececec", dim: "#9c9c9c", faint: "#555555",
  ok: "#8fcfae", warn: "#e0a878", danger: "#ec8086",
} as const;

/** How a client node is drawn: its colour, its opacity, and whether it is a hollow ring (parked). */
export type NodeLook = { color: string; opacity: number; hollow: boolean };

/**
 * Client nodes by stage (A2). Prospects are dim; sit-down and proposal are amber at 60%; won and building
 * are full amber; live retainers are gold (money); parked is a faint hollow ring with no stream. Lost is not drawn.
 */
export const STAGE_LOOK: Record<Exclude<Stage, "lost">, NodeLook> = {
  lead: { color: SCENE.dim, opacity: 1, hollow: false },
  demo_built: { color: SCENE.dim, opacity: 1, hollow: false },
  contacted: { color: SCENE.dim, opacity: 1, hollow: false },
  sitdown_booked: { color: SCENE.amber, opacity: 0.6, hollow: false },
  proposal_sent: { color: SCENE.amber, opacity: 0.6, hollow: false },
  won: { color: SCENE.amber, opacity: 1, hollow: false },
  building: { color: SCENE.amber, opacity: 1, hollow: false },
  live: { color: SCENE.gold, opacity: 1, hollow: false },
  parked: { color: SCENE.faint, opacity: 1, hollow: true },
};

/** Flat colour per stage, for places that cannot show opacity (lost falls back to faint). */
export const STAGE_COLOR: Record<Stage, string> = {
  ...Object.fromEntries(Object.entries(STAGE_LOOK).map(([k, v]) => [k, v.color])),
  lost: SCENE.faint,
} as Record<Stage, string>;

/** The legend in the Command Center's top-right corner. Each entry has a word, never colour alone. */
export const LEGEND = [
  { label: "Prospect", color: SCENE.dim, opacity: 1, hollow: false },
  { label: "Sit-down or proposal", color: SCENE.amber, opacity: 0.6, hollow: false },
  { label: "Won or building", color: SCENE.amber, opacity: 1, hollow: false },
  { label: "Live", color: SCENE.gold, opacity: 1, hollow: false },
  { label: "Parked", color: SCENE.faint, opacity: 1, hollow: true },
] as const;

export type RingState = "done" | "current" | "future";
