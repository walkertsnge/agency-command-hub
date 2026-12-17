"use client";

import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ComponentRef } from "react";
import * as THREE from "three";
type Line2 = ComponentRef<typeof Line>;
import { SCENE, type RingState } from "../palette";
import { approach, emphasisTarget } from "./emphasis";
import { core } from "./use-core-state";

const TILT = (12 * Math.PI) / 180;
export const RING_RADII = [1.95, 2.12, 2.29];
const PLAN = ["plan"] as const;

function circle(r: number, from = 0, to = Math.PI * 2, segments = 180) {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / segments;
    return [Math.cos(a) * r, Math.sin(a) * r, 0] as [number, number, number];
  });
}

const gold = new THREE.Color(SCENE.gold);
const amber = new THREE.Color(SCENE.amber);

/**
 * Phase rings (A6): three concentric thin rings tilted 12°, one per 90-day phase. Done: solid gold. Current:
 * amber with a dash pattern flowing around it and a bright tick for today. Future: rune, dashed, at 20%.
 * Gate markers (diamonds at each ring's close) show when the plan is hovered or focused. Data: plan.
 */
export function Rings({ ring, progress }: { ring: RingState[]; /** progress through the current phase, 0–1 */ progress: number | null }) {
  const lines = useRef<(Line2 | null)[]>([]);
  const tick = useRef<THREE.Mesh>(null);
  const gates = useRef<THREE.Group>(null);
  const fade = useRef({ opacity: 1, boost: 1 });
  const pts = useMemo(() => RING_RADII.map((r) => circle(r)), []);
  const current = ring.indexOf("current");
  const todayAngle = progress == null || current < 0 ? null : Math.PI / 2 - progress * Math.PI * 2;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const e = emphasisTarget(PLAN);
    fade.current.opacity = approach(fade.current.opacity, e.opacity, dt);
    fade.current.boost = approach(fade.current.boost, e.boost, dt);
    ring.forEach((state, k) => {
      const line = lines.current[k];
      if (!line) return;
      const m = line.material;
      const base = state === "done" ? 0.95 : state === "current" ? 0.85 : 0.2;
      m.opacity = Math.min(1, base * fade.current.opacity * (state === "future" ? 1 : fade.current.boost));
      if (state === "current") {
        m.dashOffset = -core.t * 0.35;
        // Ignition: the rings flash gold.
        m.color.copy(amber).lerp(gold, core.flare);
      }
    });
    if (tick.current) {
      const s = fade.current.boost > 1.1 ? 1.8 : 1;
      tick.current.scale.setScalar(approach(tick.current.scale.x, s, dt));
      (tick.current.material as THREE.MeshBasicMaterial).opacity = fade.current.opacity;
    }
    if (gates.current) {
      const show = fade.current.boost > 1.1 ? 1 : 0;
      gates.current.children.forEach((g) => {
        const mat = (g as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = approach(mat.opacity, show, dt);
      });
    }
  });

  return (
    <group rotation={[Math.PI / 2 - TILT, 0, 0]}>
      {ring.slice(0, 3).map((state, k) => (
        <Line
          key={k}
          ref={(el) => void (lines.current[k] = el)}
          points={pts[k]}
          color={state === "done" ? SCENE.gold : state === "current" ? SCENE.amber : SCENE.rune}
          lineWidth={state === "future" ? 1 : 1.5}
          dashed={state !== "done"}
          dashSize={state === "current" ? 0.22 : 0.08}
          gapSize={state === "current" ? 0.1 : 0.12}
          transparent
          opacity={state === "done" ? 0.95 : state === "current" ? 0.85 : 0.2}
          toneMapped={false}
          depthWrite={false}
        />
      ))}
      {todayAngle != null ? (
        <mesh ref={tick} position={[Math.cos(todayAngle) * RING_RADII[current], Math.sin(todayAngle) * RING_RADII[current], 0]} rotation={[0, 0, todayAngle]}>
          <boxGeometry args={[0.28, 0.035, 0.035]} />
          <meshBasicMaterial color={SCENE.ink} transparent toneMapped={false} />
        </mesh>
      ) : null}
      <group ref={gates}>
        {RING_RADII.slice(0, Math.min(3, ring.length)).map((r, k) => (
          <mesh key={k} position={[0, r, 0]} rotation={[0, 0, Math.PI / 4]}>
            <planeGeometry args={[0.11, 0.11]} />
            <meshBasicMaterial color={ring[k] === "done" ? SCENE.gold : SCENE.ink} transparent opacity={0} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
