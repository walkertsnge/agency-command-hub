"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { engine, frame } from "../engine-store";
import type { SceneData } from "../scene-data";

/**
 * The orb's five states (A7). Dormant: no plan start date or no clients. Idle: the default. Attentive: the
 * pointer is over the hero or a panel is hovered. Pulse: an activity row just arrived. Alert: an unresolved
 * critical alert. Everything lerps (~600–900 ms); nothing snaps.
 */
export type CoreMode = "dormant" | "idle" | "attentive" | "pulse" | "alert";

export const MILESTONES = [0.25, 0.5, 0.75, 1] as const;
const STORE_KEY = "engine.milestones";

/** Mutable per-frame state shared by the core's layers; written by useCoreBrain, read in their useFrame. */
export const core = {
  mode: "idle" as CoreMode,
  /** Engine time in seconds: only advances while the scene is running and motion is allowed. */
  t: 0,
  intensity: 0,
  breath: 0.5,
  period: 6,
  irisDir: new THREE.Vector3(0, 0.15, 1).normalize(),
  alert: 0,
  /** Ignition flourish, 0–1 (A7). */
  flare: 0,
  flareText: null as string | null,
  /** Rib emissive pulse, 0–1, once per activity event. */
  shellPulse: 0,
  /** Shell rotation multiplier: half while attentive. */
  shellSpeed: 1,
  shockwaves: [] as number[],
  /** Client id → engine time a flash/burst started (node flash, stream 3× for 1.5 s). */
  flashes: new Map<string, number>(),
  /** A dataset's centroid in engine space for the iris to look at; set by the focus layer. */
  attention: null as THREE.Vector3 | null,
};

// Dev only: lets the browser check read the engine state (mode, iris, pulses) without pixel-peeping.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") Object.assign(window, { __engineCore: core, __engine: engine, __engineFrame: frame });

/** The orb's world centre: the engine group's position (set by the canvas). */
export const ORB_CENTER = new THREE.Vector3();

const damp = (cur: number, target: number, lambda: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const tmp = { ray: new THREE.Ray(), p: new THREE.Vector3(), cam: new THREE.Vector3(), want: new THREE.Vector3(), ndc: new THREE.Vector2(), rc: new THREE.Raycaster() };

function crossedMilestones(): number[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function mrrProgressOf(scene: SceneData) {
  return scene.mrrCents != null && scene.mrrTargetCents ? Math.min(1, Math.max(0, scene.mrrCents / scene.mrrTargetCents)) : null;
}

/** Runs the state machine every frame. Mount once inside the canvas. */
export function useCoreBrain(scene: SceneData, running: boolean, reduced: boolean) {
  const progress = mrrProgressOf(scene);

  // Milestone ignition: once per device per milestone, stored in localStorage.
  useEffect(() => {
    if (progress == null || reduced) return;
    const done = crossedMilestones();
    const next = MILESTONES.filter((m) => progress >= m && !done.includes(m));
    if (!next.length) return;
    const top = next[next.length - 1];
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify([...done, ...next]));
    } catch {}
    core.flare = 1;
    core.flareText = `${Math.round(top * 100)}% of day-90 MRR`;
    window.dispatchEvent(new CustomEvent("engine:ignition", { detail: core.flareText }));
  }, [progress, reduced]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    if (running && !reduced) core.t += dt;
    const { hovered, focused } = engine.get();

    // Pulses queued by the activity listener: a shockwave each, and the client's node flashes.
    while (frame.pulses.length) {
      const id = frame.pulses.shift()!;
      core.shockwaves.push(core.t);
      core.shellPulse = 1;
      if (id) core.flashes.set(id, core.t);
    }
    core.shockwaves = core.shockwaves.filter((s) => core.t - s < 1.2);
    for (const [id, s] of core.flashes) if (core.t - s > 1.5) core.flashes.delete(id);

    const pulsing = core.shockwaves.length > 0;
    const attentive = frame.pointerInHero || hovered != null || focused != null;
    core.mode = scene.dormant ? "dormant" : scene.alertHigh ? "alert" : pulsing ? "pulse" : attentive ? "attentive" : "idle";

    // Brightness: 0.25 + 0.75 × MRR progress; 0.25 while MRR is unknown; 15% when dormant. Fades in from 0 at boot.
    const target = scene.dormant ? 0.15 : 0.25 + 0.75 * (progress ?? 0);
    core.intensity = damp(core.intensity, target, 3.5, dt);
    core.alert = damp(core.alert, scene.alertHigh ? 1 : 0, 3.5, dt);
    core.flare = Math.max(0, core.flare - dt / 2.4);
    core.shellPulse = Math.max(0, core.shellPulse - dt / 0.9);
    core.shellSpeed = damp(core.shellSpeed, core.mode === "attentive" ? 0.5 : 1, 3, dt);

    // Breathing: faster with more activity today; a double beat on alert. Still under reduced motion.
    core.period = scene.dormant ? 6 : Math.min(6, Math.max(2.5, 6 - scene.activityToday * 0.25));
    if (reduced) core.breath = 0.5;
    else {
      const ph = (core.t / core.period) % 1;
      const beat = (x: number) => Math.exp(-((x * 9) ** 2));
      core.breath = scene.alertHigh ? Math.min(1, beat(ph - 0.25) + 0.7 * beat(ph - 0.42)) : 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
    }

    // The iris: toward the cursor's projected direction (max 0.35 rad), the hovered dataset, or a slow wander.
    tmp.cam.copy(state.camera.position).sub(ORB_CENTER).normalize();
    if (core.attention && (hovered || focused)) {
      tmp.want.copy(core.attention).sub(ORB_CENTER).normalize();
    } else if (frame.pointerInHero && !reduced) {
      tmp.ndc.set(frame.ndc.x, frame.ndc.y);
      tmp.rc.setFromCamera(tmp.ndc, state.camera);
      tmp.rc.ray.closestPointToPoint(ORB_CENTER, tmp.p);
      tmp.want.copy(tmp.p).sub(ORB_CENTER).multiplyScalar(0.45).add(tmp.cam).normalize();
    } else {
      const t = core.t;
      tmp.want.set(Math.sin(t * 0.13) * 0.28, Math.sin(t * 0.21 + 1.3) * 0.18 + 0.1, 0).add(tmp.cam).normalize();
    }
    // Clamp to 0.35 rad from the camera direction so it always reads as looking at you.
    const ang = tmp.want.angleTo(tmp.cam);
    if (ang > 0.35) tmp.want.lerpVectors(tmp.cam, tmp.want, 0.35 / ang).normalize();
    core.irisDir.lerp(tmp.want, 1 - Math.exp(-4 * dt)).normalize();
  });
}
