"use client";

import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ComponentRef } from "react";
import type { DatasetKey } from "../engine-store";
import { SCENE } from "../palette";
import { SHELL_RADIUS } from "../scene-data";
import { approach, emphasisTarget } from "./emphasis";
import { shellPoints } from "./layout";

/** Which panel each orbital shell belongs to (A10). */
const SHELL_KEYS: Record<keyof typeof SHELL_RADIUS, DatasetKey[]> = {
  inner: ["health", "revenue"],
  middle: ["builds"],
  outer: ["pipeline"],
  far: ["pipeline", "outreach"],
};
const SHELLS = Object.keys(SHELL_RADIUS) as (keyof typeof SHELL_RADIUS)[];

/** Orbital shells (A6): faint rune ellipses at 12%, one per stage group. Inner Live, middle Won/Building, outer open pipeline, far prospects. */
export function Orbits() {
  const lines = useRef<(ComponentRef<typeof Line> | null)[]>([]);
  const fades = useRef(SHELLS.map(() => ({ opacity: 1, boost: 1 })));
  const pts = useMemo(() => SHELLS.map((s) => shellPoints(SHELL_RADIUS[s])), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    SHELLS.forEach((s, k) => {
      const e = emphasisTarget(SHELL_KEYS[s]);
      const f = fades.current[k];
      f.opacity = approach(f.opacity, e.opacity, dt);
      f.boost = approach(f.boost, e.boost, dt);
      const line = lines.current[k];
      if (line) line.material.opacity = Math.min(0.5, 0.12 * f.opacity * (f.boost > 1.05 ? 2.4 : 1));
    });
  });
  return SHELLS.map((s, k) => (
    <Line
      key={s}
      ref={(el) => void (lines.current[k] = el)}
      points={pts[k]}
      color={SCENE.rune}
      lineWidth={1}
      transparent
      opacity={0.12}
      depthWrite={false}
      toneMapped={false}
    />
  ));
}
