import type { Stage } from "@/lib/pipeline";

/** Mirrors the CSS tokens in app/globals.css: WebGL cannot read CSS variables. */
export const SCENE = {
  bg: "#07080a",
  rock: "#262b33",
  ground: "#08090b",
  core: "#0f1317",
  signal: "#4ce0f5",
  ok: "#3ddc97",
  dim: "#8a929d",
  faint: "#3a414b",
  proposal: "#2e9bb0",
  ink: "#e7eaee",
} as const;

/**
 * Client points in the hero, by pipeline stage. One accent: prospects are grey, a sent proposal
 * is a dimmed signal, won and building are full signal, live retainers are "ok" green.
 */
export const STAGE_COLOR: Record<Stage, string> = {
  lead: SCENE.dim,
  demo_built: SCENE.dim,
  contacted: SCENE.dim,
  sitdown_booked: SCENE.dim,
  proposal_sent: SCENE.proposal,
  won: SCENE.signal,
  building: SCENE.signal,
  live: SCENE.ok,
  parked: SCENE.faint,
  lost: SCENE.faint,
};

export const LEGEND = [
  { label: "Prospect", color: SCENE.dim },
  { label: "Proposal", color: SCENE.proposal },
  { label: "Won or building", color: SCENE.signal },
  { label: "Live", color: SCENE.ok },
] as const;

export type RingState = "done" | "current" | "future";
