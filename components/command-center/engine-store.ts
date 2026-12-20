"use client";

import { useSyncExternalStore } from "react";

/** Each bento panel is a lens on one part of the engine; this key links it to that part of the core (A10). */
export type DatasetKey = "alerts" | "plan" | "revenue" | "today" | "pipeline" | "outreach" | "builds" | "health" | "activity";

export const DATASET_KEYS: DatasetKey[] = ["alerts", "revenue", "today", "pipeline", "outreach", "builds", "health", "plan", "activity"];

export const DATASET_LABEL: Record<DatasetKey, string> = {
  alerts: "Alerts",
  plan: "90-day plan",
  revenue: "Revenue",
  today: "Next steps",
  pipeline: "Pipeline",
  outreach: "Outreach",
  builds: "Builds",
  health: "Client health",
  activity: "Activity",
};

export type EngineState = { hovered: DatasetKey | null; focused: DatasetKey | null; hoveredClient: string | null };

/**
 * A tiny external store (no dependency): the DOM panels write to it, React components read it through
 * useEngine, and the R3F scene reads `engine.get()` inside useFrame, so a hover never re-renders the canvas tree.
 */
function createEngineStore() {
  let state: EngineState = { hovered: null, focused: null, hoveredClient: null };
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<EngineState>) {
      const next = { ...state, ...patch };
      if (next.hovered === state.hovered && next.focused === state.focused && next.hoveredClient === state.hoveredClient) return;
      state = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

export const engine = createEngineStore();

const SERVER_STATE: EngineState = { hovered: null, focused: null, hoveredClient: null };

export function useEngine<T>(select: (s: EngineState) => T): T {
  return useSyncExternalStore(
    engine.subscribe,
    () => select(engine.get()),
    () => select(SERVER_STATE),
  );
}

/**
 * Per-frame values that never go through React: scroll progress (A5), whether the pointer is over the hero,
 * the activity pulses waiting to be played (A7), the perf tier (A12). Written by DOM listeners, read in useFrame.
 */
export const frame = {
  /** 0 at the top of the Command Center, 1 when the bento's top reaches 15% of the viewport. */
  p: 0,
  /** The pointer is over the hero (not over a panel): the orb looks at it. */
  pointerInHero: false,
  /** Pointer in normalised device coordinates over the viewport, -1..1. */
  ndc: { x: 0, y: 0 },
  /** Activity rows that arrived since the last frame: one shockwave each (client id or null). */
  pulses: [] as (string | null)[],
  /** Set by PerformanceMonitor; also mirrored on <html data-perf>. */
  perf: "high" as "high" | "low",
  /** The left edge of the docked focus sheet in CSS px, or null: the core is reframed into the space left of it. */
  sheetLeft: null as number | null,
  /** Focus mode: wheel and drag orbit the camera up to ±20° (radians). */
  orbit: { yaw: 0, pitch: 0 },
  /** Reduced motion: camera moves snap (the DOM crossfades instead of flying). */
  reduced: false,
};
