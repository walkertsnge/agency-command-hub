import * as THREE from "three";
import { STAGE_IDS } from "@/lib/pipeline";
import { SHELL_RADIUS, shellOf, type SceneClient } from "../scene-data";

/** The engine group sits at this height above the floor; everything below is in engine-local units. */
export const CORE_Y = 1.6;
export const ORB_RADIUS = 0.9;
/** Orbital shells lie in a plane tilted slightly toward the camera so they read as ellipses. */
export const ORBIT_TILT = 0.16;

export type Slot = {
  client: SceneClient;
  index: number;
  shell: keyof typeof SHELL_RADIUS;
  r: number;
  a0: number;
  /** rad/s; inner shells turn a little faster, like a vortex. */
  speed: number;
  /** Small vertical offset so a shell is not a flat line of beads. */
  y: number;
};

/** One slot per drawn client (Lost excluded), spread evenly around its shell. */
export function layoutClients(clients: SceneClient[]): Slot[] {
  const byShell = new Map<string, SceneClient[]>();
  for (const c of clients) {
    const s = shellOf(c.stage);
    if (!s) continue;
    byShell.set(s, [...(byShell.get(s) ?? []), c]);
  }
  const slots: Slot[] = [];
  const offset = { inner: 0.3, middle: 1.1, outer: 2.2, far: 0.7 } as const;
  for (const [shell, unsorted] of byShell) {
    // Stage by stage around the shell, so a stage's nodes sit together (the Pipeline focus draws an arc per stage).
    const list = [...unsorted].sort((a, b) => STAGE_IDS.indexOf(a.stage) - STAGE_IDS.indexOf(b.stage));
    const key = shell as keyof typeof SHELL_RADIUS;
    const r = SHELL_RADIUS[key];
    list.forEach((client, k) => {
      slots.push({
        client,
        index: slots.length,
        shell: key,
        r,
        a0: offset[key] + (k / list.length) * Math.PI * 2,
        speed: 0.12 / r,
        y: (((k * 53) % 7) - 3) * 0.05,
      });
    });
  }
  return slots;
}

const tilt = new THREE.Matrix4().makeRotationX(ORBIT_TILT);

/** Where a slot is at engine time t, in engine-local coordinates. */
export function slotPosition(s: Slot, t: number, out: THREE.Vector3) {
  const a = s.a0 + t * s.speed;
  out.set(Math.cos(a) * s.r, s.y + Math.sin(t * 0.5 + s.r) * 0.06, Math.sin(a) * s.r);
  return out.applyMatrix4(tilt);
}

/** Points on a shell's circle (for drei Line), in engine-local coordinates. */
export function shellPoints(r: number, segments = 160) {
  const pts: [number, number, number][] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    v.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyMatrix4(tilt);
    pts.push([v.x, v.y, v.z]);
  }
  return pts;
}
