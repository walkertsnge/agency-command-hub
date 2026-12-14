"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SCENE } from "../palette";
import { approach, emphasisTarget } from "./emphasis";

const COUNT = 600;

/** Ambient motes in the fog (A6): 600 static points, --ink-faint at 20%. Outreach focus gives them meaning (sparks.tsx). */
export function Dust() {
  const mat = useRef<THREE.PointsMaterial>(null);
  const geo = useMemo(() => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      const r = 2.5 + rnd() * 16;
      const a = rnd() * Math.PI * 2;
      pos.set([Math.cos(a) * r, rnd() * 6 - 1.2, Math.sin(a) * r - 2], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const fade = useRef(1);
  useFrame((_, delta) => {
    fade.current = approach(fade.current, emphasisTarget(["outreach"]).opacity, Math.min(delta, 0.1));
    if (mat.current) mat.current.opacity = 0.2 * fade.current;
  });
  return (
    <points geometry={geo}>
      <pointsMaterial ref={mat} color={SCENE.faint} size={0.035} sizeAttenuation transparent opacity={0.2} depthWrite={false} />
    </points>
  );
}
