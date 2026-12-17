"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { frame } from "../engine-store";
import { useMatcap } from "./theme-assets";
import { SCENE } from "../palette";

type Monolith = { x: number; z: number; h: number; w: number };

/** Monoliths drawn per perf tier (A12): the nearest 180 on low, all 420 otherwise. */
export const FLOOR_COUNT = { high: 420, low: 180 } as const;
const CLEARING = 9;

/** The basalt field: a seeded grid around a clearing of radius 9, nearest first, the same on every load. */
const FIELD: Monolith[] = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: (Monolith & { d: number })[] = [];
  for (let i = -18; i <= 18; i++)
    for (let j = -18; j <= 7; j++) {
      const x = i * 1.5 + (rnd() - 0.5) * 0.3;
      const z = j * 1.5 + (rnd() - 0.5) * 0.3;
      const d = Math.hypot(x, z);
      if (d < CLEARING) continue;
      const back = Math.max(0, -z) / 24; // a little taller toward the back, never over 1.2
      out.push({ x, z, d, h: Math.min(1.2, 0.12 + rnd() * 0.55 + back * 0.5), w: 0.8 + rnd() * 0.25 });
    }
  return out.sort((a, b) => a.d - b.d).slice(0, FLOOR_COUNT.high);
})();

// One floor per page: per-frame state lives outside React on purpose.
const LIFT = new Float32Array(FIELD.length);
const tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), hit: new THREE.Vector3(), cur: new THREE.Vector3(0, 0, 10), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc: new THREE.Vector2() };

/**
 * The floor (A6): short dark basalt monoliths, lit from below by ember and fogged with veil. A warm amber light
 * follows the cursor over the hero and the monoliths near it rise. Data: pointer only.
 */
export function Floor({ running }: { running: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  // Perf tier low: a matcap (Part B's matcap-basalt.png) costs far less than the lit material.
  const lit = useMemo(() => new THREE.MeshStandardMaterial({ color: SCENE.rock, roughness: 0.82, metalness: 0.15 }), []);
  const matcap = useMatcap("/theme/matcap-basalt.png");
  const cheap = useMemo(() => (matcap ? new THREE.MeshMatcapMaterial({ matcap, color: "#8a8178" }) : null), [matcap]);
  useEffect(() => () => lit.dispose(), [lit]);
  useEffect(() => () => cheap?.dispose(), [cheap]);

  useLayoutEffect(() => {
    const m = mesh.current!;
    FIELD.forEach((o, k) => {
      tmp.p.set(o.x, 0, o.z);
      tmp.s.set(o.w, o.h, o.w);
      m.setMatrixAt(k, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    });
    m.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    const m = mesh.current!;
    const count = frame.perf === "low" ? FLOOR_COUNT.low : FLOOR_COUNT.high;
    if (m.count !== count) m.count = count;
    const mat = frame.perf === "low" && cheap ? cheap : lit;
    if (m.material !== mat) m.material = mat;
    const inside = running && frame.pointerInHero;
    if (inside) {
      tmp.ndc.set(frame.ndc.x, frame.ndc.y);
      state.raycaster.setFromCamera(tmp.ndc, state.camera);
      const hit = state.raycaster.intersectObject(m, false)[0];
      if (hit) tmp.hit.copy(hit.point);
      else if (!state.raycaster.ray.intersectPlane(tmp.plane, tmp.hit)) tmp.hit.copy(tmp.cur);
      tmp.cur.lerp(tmp.hit, 0.35);
    }
    const l = light.current!;
    tmp.p.copy(state.camera.position).sub(tmp.cur).normalize().multiplyScalar(0.6);
    l.position.set(tmp.cur.x + tmp.p.x, tmp.cur.y + 1.1, tmp.cur.z + tmp.p.z);
    l.intensity += ((inside ? 26 : 0) - l.intensity) * 0.08;

    let dirty = false;
    for (let k = 0; k < count; k++) {
      const o = FIELD[k];
      const d = Math.hypot(o.x - tmp.cur.x, o.z - tmp.cur.z);
      const target = inside && d < 3.2 ? (1 - d / 3.2) ** 2 * 0.6 : 0;
      const next = LIFT[k] + (target - LIFT[k]) * 0.08;
      if (Math.abs(next - LIFT[k]) > 0.001) {
        LIFT[k] = next;
        tmp.p.set(o.x, next, o.z);
        tmp.s.set(o.w, o.h, o.w);
        m.setMatrixAt(k, tmp.m.compose(tmp.p, tmp.q, tmp.s));
        dirty = true;
      }
    }
    if (dirty) m.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color={SCENE.ground} roughness={1} />
      </mesh>
      <instancedMesh ref={mesh} args={[geo, lit, FIELD.length]} frustumCulled={false} />
      <pointLight ref={light} color={SCENE.amber} intensity={0} distance={6} decay={2} />
    </>
  );
}
