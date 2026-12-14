"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { frame } from "../engine-store";
import type { SceneData } from "../scene-data";
import { Dust } from "./dust";
import { CORE_Y } from "./layout";
import { Nodes } from "./nodes";
import { Orb } from "./orb";
import { Orbits } from "./orbits";
import { Overlays } from "./overlays";
import { Rings } from "./rings";
import { Shell } from "./shell";
import { Shockwaves } from "./shockwave";
import { Streams } from "./streams";
import { mrrProgressOf, ORB_CENTER, useCoreBrain } from "./use-core-state";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The core and everything that orbits it, as separate layers so each can be dimmed on its own (A6).
 * Scrolling past the hero scales the whole engine from 1 to 0.62 (A5).
 */
export function Engine({ scene, running, reduced, children }: { scene: SceneData; running: boolean; reduced: boolean; children?: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useCoreBrain(scene, running, reduced);
  const progress = mrrProgressOf(scene);
  // Progress through the current phase, for the today tick on its ring.
  const current = scene.ring.indexOf("current");
  const phaseStart = current > 0 ? scene.gates[current - 1] : 0;
  const phaseEnd = current >= 0 ? scene.gates[current] : 1;
  const phaseProgress = scene.today == null || current < 0 ? null : Math.min(1, Math.max(0, (scene.today - phaseStart) / (phaseEnd - phaseStart)));

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.scale.setScalar(1 - 0.38 * easeInOut(frame.p));
    g.getWorldPosition(ORB_CENTER);
  });

  return (
    <group ref={group} position={[0, CORE_Y, 0]}>
      <Orb progress={progress} />
      <Shell />
      <Rings ring={scene.ring} progress={phaseProgress} />
      <Orbits />
      <Nodes clients={scene.clients} />
      <Streams clients={scene.clients} reduced={reduced} />
      <Overlays clients={scene.clients} outreach={scene.outreach} />
      <Shockwaves />
      {children}
      <Dust />
    </group>
  );
}

