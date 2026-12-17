"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { SCENE } from "../palette";
import { ORB_RADIUS } from "./layout";
import { core } from "./use-core-state";

const MAX = 4;

/** Pulse (A7): each new activity row sends one ring out from the orb, 0.9 → 4.5 radius over 1.2 s, amber → transparent. */
export function Shockwaves() {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ camera }) => {
    for (let k = 0; k < MAX; k++) {
      const m = rings.current[k];
      if (!m) continue;
      const start = core.shockwaves[k];
      if (start == null) {
        m.visible = false;
        continue;
      }
      const t = Math.min(1, (core.t - start) / 1.2);
      const r = ORB_RADIUS + (4.5 - ORB_RADIUS) * (1 - (1 - t) ** 3);
      m.visible = true;
      m.scale.setScalar(r);
      m.quaternion.copy(camera.quaternion);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    }
  });
  return Array.from({ length: MAX }, (_, k) => (
    <mesh key={k} ref={(el) => void (rings.current[k] = el)} visible={false}>
      <ringGeometry args={[0.97, 1, 96]} />
      <meshBasicMaterial color={SCENE.amber} transparent opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  ));
}
