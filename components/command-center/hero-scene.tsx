"use client";

import { Html, Line, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import type { SceneClient } from "./scene-data";
type OrbitClient = Pick<SceneClient, "slug" | "name" | "stage" | "nextAction">;
import { STAGE_LABEL, STAGES } from "@/lib/pipeline";
import { frame } from "./engine-store";
import { SCENE, STAGE_COLOR, type RingState } from "./palette";

export type PointerState = { inside: boolean };

export type HeroSceneProps = {
  clients: OrbitClient[];
  /** MRR as a share of the day-90 target, 0–1. null until revenue is tracked: the core stays dark. */
  mrrProgress: number | null;
  /** One entry per plan phase. */
  ring: RingState[];
  /** Where today sits on the ring, 0–1 around it. null when the plan has no start date. */
  today: number | null;
  /** false: render one frame and stop (hidden, scrolled away or reduced motion). */
  running: boolean;
  /** Touch devices: slow auto-orbit instead of following the cursor. */
  coarse: boolean;
  pointer: RefObject<PointerState>;
  eventSource: RefObject<HTMLElement | null>;
  onReady: () => void;
};

const MAX_YAW = (6 * Math.PI) / 180; // 6° tilt toward the cursor, no more
const MAX_PITCH = (3 * Math.PI) / 180;
export const CORE_Y = 1.6;
const RING_R = 2.3;
const RING_GAP = 0.07;
const STAGE_ORDER = STAGES.map((s) => s.id);

/** Caps rendering at 60 fps and stops it entirely when not running (frameloop is "demand"). */
function Driver({ running }: { running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
    if (!running) return;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 1000 / 61) return;
      last = t;
      invalidate();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, invalidate]);
  return null;
}

// Scratch objects reused every frame (one hero per page), kept out of React state on purpose.
const v = { base: new THREE.Vector3(0, 6.2, 15.5), target: new THREE.Vector3(0, 1.4, 0), up: new THREE.Vector3(0, 1, 0), off: new THREE.Vector3() };
const tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), hit: new THREE.Vector3(), cur: new THREE.Vector3(0, 0, 4), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) };

/** Damped camera: eases toward the cursor (max 6°), or auto-orbits slowly on touch screens. */
function Rig({ pointer, coarse, running }: { pointer: RefObject<PointerState>; coarse: boolean; running: boolean }) {
  const yaw = useRef(0);
  const pitch = useRef(0);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const inside = running && pointer.current.inside;
    const ty = coarse ? (running ? Math.sin(t * 0.08) * 0.35 : 0) : inside ? state.pointer.x * MAX_YAW : 0;
    const tp = coarse || !inside ? 0 : -state.pointer.y * MAX_PITCH;
    yaw.current += (ty - yaw.current) * 0.045;
    pitch.current += (tp - pitch.current) * 0.045;
    v.off.copy(v.base).sub(v.target).applyAxisAngle(v.up, -yaw.current);
    v.off.y += pitch.current * 16;
    state.camera.position.copy(v.target).add(v.off);
    state.camera.lookAt(v.target);
    if (state.camera instanceof THREE.PerspectiveCamera) {
      const fov = state.size.width < 700 ? 52 : 40;
      if (state.camera.fov !== fov) {
        state.camera.fov = fov;
        state.camera.updateProjectionMatrix();
      }
    }
  });
  return null;
}

type Monolith = { x: number; z: number; h: number; w: number };

/** The basalt field: a seeded grid, so it is the same on every load. */
const FIELD: Monolith[] = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: Monolith[] = [];
  for (let i = 0; i < 30; i++)
    for (let j = 0; j < 20; j++) {
      const x = (i - 14.5) * 1.5;
      const z = (j - 14) * 1.5;
      if (Math.hypot(x, z) < 5.4) continue; // clearing around the core
      const back = Math.max(0, -z); // taller toward the back so the front row never blocks the core
      out.push({ x, z, h: Math.max(0.15, 0.25 + back * 0.22 + rnd() * (0.6 + back * 0.12) - (z > 3 ? 0.1 : 0)), w: 0.8 + rnd() * 0.25 });
    }
  return out;
})();
const LIFT = new Float32Array(FIELD.length);

/** Basalt field on a grid (instanced). A cold light follows the cursor; nearby monoliths rise. */
function Field({ pointer, running }: { pointer: RefObject<PointerState>; running: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);

  const place = (k: number) => {
    const o = FIELD[k];
    tmp.p.set(o.x, LIFT[k], o.z);
    tmp.s.set(o.w, o.h, o.w);
    mesh.current!.setMatrixAt(k, tmp.m.compose(tmp.p, tmp.q, tmp.s));
  };

  useLayoutEffect(() => {
    FIELD.forEach((_, k) => place(k));
    mesh.current!.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    const inside = running && pointer.current.inside;
    if (inside) {
      state.raycaster.setFromCamera(state.pointer, state.camera);
      // Aim at the surface actually under the cursor: a monolith top or face, else the ground.
      const hit = state.raycaster.intersectObject(mesh.current!, false)[0];
      if (hit) tmp.hit.copy(hit.point);
      else if (!state.raycaster.ray.intersectPlane(tmp.plane, tmp.hit)) tmp.hit.copy(tmp.cur);
      tmp.cur.lerp(tmp.hit, 0.35);
    }
    const l = light.current!;
    // Just above and slightly toward the camera from the point under the cursor, so the pool of light sits on it.
    tmp.p.copy(state.camera.position).sub(tmp.cur).normalize().multiplyScalar(0.6);
    l.position.set(tmp.cur.x + tmp.p.x, tmp.cur.y + 1.1, tmp.cur.z + tmp.p.z);
    l.intensity += ((inside ? 40 : 10) - l.intensity) * 0.08;

    let dirty = false;
    for (let k = 0; k < FIELD.length; k++) {
      const o = FIELD[k];
      const d = Math.hypot(o.x - tmp.cur.x, o.z - tmp.cur.z);
      const target = inside && d < 3.2 ? (1 - d / 3.2) ** 2 * 0.9 : 0;
      const next = LIFT[k] + (target - LIFT[k]) * 0.08;
      if (Math.abs(next - LIFT[k]) > 0.001) {
        LIFT[k] = next;
        place(k);
        dirty = true;
      }
    }
    if (dirty) mesh.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[geo, undefined, FIELD.length]} frustumCulled={false}>
        <meshStandardMaterial color={SCENE.rock} roughness={0.86} metalness={0.12} />
      </instancedMesh>
      <pointLight ref={light} color={SCENE.amber} intensity={10} distance={7} decay={2} />
    </>
  );
}

/** The core: glow tracks MRR progress; ring arcs are the plan phases (done solid, current pulsing, future dashed). */
export function Core({ mrrProgress, ring, today, running }: { mrrProgress: number | null; ring: RingState[]; today: number | null; running: boolean }) {
  const spin = useRef<THREE.Group>(null);
  const outer = useRef<THREE.Group>(null);
  const pulse = useRef<THREE.MeshBasicMaterial>(null);
  const p = mrrProgress ?? 0;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.17, 1)), []);
  const n = Math.max(ring.length, 1);
  const arc = (Math.PI * 2) / n - RING_GAP;
  const dashed = useMemo(
    () =>
      ring.map((_, k) => {
        const start = (k * Math.PI * 2) / n + RING_GAP / 2;
        return Array.from({ length: 81 }, (_, i) => {
          const a = start + (arc * i) / 80;
          return [Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0] as [number, number, number];
        });
      }),
    [ring, n, arc],
  );
  const todayAngle = today == null ? null : today * Math.PI * 2;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // Scrolling past the hero shrinks the core to 62% (A5).
    const e = frame.p < 0.5 ? 4 * frame.p ** 3 : 1 - (-2 * frame.p + 2) ** 3 / 2;
    outer.current?.scale.setScalar(1 - 0.38 * e);
    if (running && spin.current) {
      spin.current.rotation.y = t * 0.18;
      spin.current.rotation.x = Math.sin(t * 0.3) * 0.12;
    }
    if (pulse.current) pulse.current.opacity = running ? 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.4)) : 0.6;
  });

  return (
    <group ref={outer} position={[0, CORE_Y, 0]}>
      <group ref={spin}>
        <mesh>
          <icosahedronGeometry args={[1.15, 1]} />
          <meshStandardMaterial color={SCENE.rock} roughness={0.3} metalness={0.7} flatShading emissive={SCENE.amber} emissiveIntensity={0.04 + p * 0.9} toneMapped={false} />
        </mesh>
        <lineSegments geometry={edges}>
          <lineBasicMaterial color={SCENE.amber} transparent opacity={mrrProgress == null ? 0.12 : 0.2 + p * 0.5} />
        </lineSegments>
      </group>
      <pointLight color={SCENE.amber} intensity={4 + p * 60} distance={11} decay={2} />
      <group rotation={[0.95, 0, 0]}>
        {ring.map((state, k) =>
          state === "future" ? (
            <Line key={k} points={dashed[k]} color={SCENE.dim} dashed dashSize={0.12} gapSize={0.1} lineWidth={1} transparent opacity={0.5} />
          ) : (
            <mesh key={k} rotation={[0, 0, (k * Math.PI * 2) / n + RING_GAP / 2]}>
              <torusGeometry args={[RING_R, 0.03, 6, 96, arc]} />
              <meshBasicMaterial ref={state === "current" ? pulse : undefined} color={SCENE.amber} transparent opacity={state === "done" ? 0.95 : 0.6} toneMapped={false} />
            </mesh>
          ),
        )}
        {todayAngle != null ? (
          <mesh position={[Math.cos(todayAngle) * RING_R, Math.sin(todayAngle) * RING_R, 0]} rotation={[0, 0, todayAngle]}>
            <boxGeometry args={[0.4, 0.06, 0.06]} />
            <meshBasicMaterial color={SCENE.ink} toneMapped={false} />
          </mesh>
        ) : null}
      </group>
    </group>
  );
}

/** One point of light per client, orbiting the core. Hover shows name and next action; click opens the client. */
export function Orbiters({ clients, running }: { clients: OrbitClient[]; running: boolean }) {
  const router = useRouter();
  const [hover, setHover] = useState<string | null>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const items = useMemo(
    () =>
      clients.map((c, i) => {
        const si = Math.min(STAGE_ORDER.indexOf(c.stage), 7);
        return { c, r: 4.6 - si * 0.2 + (i % 3) * 0.12, a0: i * 2.39, speed: (0.05 + ((i * 37) % 10) / 200) * (i % 2 ? 1 : -1), y: CORE_Y + (((i * 53) % 7) - 3) * 0.12, big: si >= 5 };
      }),
    [clients],
  );

  useFrame(({ clock }) => {
    const t = running ? clock.elapsedTime : 0;
    items.forEach((o, i) => {
      const g = groups.current[i];
      if (!g) return;
      const a = o.a0 + t * o.speed;
      g.position.set(Math.cos(a) * o.r, o.y + Math.sin(t * 0.7 + o.r) * 0.12, Math.sin(a) * o.r);
    });
  });

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  return items.map((o, i) => {
    const on = hover === o.c.slug;
    return (
      <group key={o.c.slug} ref={(el) => void (groups.current[i] = el)}>
        <mesh scale={on ? 1.6 : 1}>
          <sphereGeometry args={[o.big ? 0.11 : 0.075, 16, 16]} />
          <meshBasicMaterial color={STAGE_COLOR[o.c.stage]} toneMapped={false} />
        </mesh>
        {/* Larger invisible hit target: a 0.075 sphere is too small to hover. */}
        <mesh
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(o.c.slug);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHover((h) => (h === o.c.slug ? null : h));
            document.body.style.cursor = "";
          }}
          onClick={(e) => {
            e.stopPropagation();
            router.push(`/clients/${o.c.slug}`);
          }}
        >
          <sphereGeometry args={[0.32, 8, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {on ? (
          <Html position={[0, 0.42, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
            <div className="w-max max-w-64 border border-line-hi rounded-xs bg-glass-solid px-2.5 py-1.5 text-[13px] text-ink">
              <p className="font-medium">{o.c.name}</p>
              <p className="tabular text-[12px] text-ink-dim">
                {STAGE_LABEL[o.c.stage]}
                {o.c.nextAction ? ` · ${o.c.nextAction}` : ""}
              </p>
            </div>
          </Html>
        ) : null}
      </group>
    );
  });
}

export default function HeroScene({ clients, mrrProgress, ring, today, running, coarse, pointer, eventSource, onReady }: HeroSceneProps) {
  const [fx, setFx] = useState(true);
  return (
    <Canvas
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      frameloop="demand"
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 6.2, 15.5], fov: 40, near: 0.1, far: 140 }}
      onCreated={(state) => {
        // R3F's default pointer math uses offsetX/Y, which is relative to whichever overlay element is
        // under the cursor (title, spacer…), not the hero. That put the cursor light off to the side.
        // Measure against the hero itself instead.
        state.setEvents({
          compute: (event, s) => {
            const r = (eventSource.current ?? s.gl.domElement).getBoundingClientRect();
            s.pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
            s.raycaster.setFromCamera(s.pointer, s.camera);
          },
        });
        onReady();
      }}
    >
      <Driver running={running} />
      <color attach="background" args={[SCENE.bg]} />
      <fogExp2 attach="fog" args={[SCENE.bg, 0.04]} />
      <hemisphereLight args={["#1b1430", "#000000", 2.2]} />
      {/* The single cold light, low and in front: lights the monolith faces from below. */}
      <directionalLight color="#b9c6cf" intensity={3.2} position={[-3, -1, 8]} />
      <directionalLight color={SCENE.amber} intensity={1.2} position={[6, 9, -10]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color={SCENE.ground} roughness={1} />
      </mesh>
      <Rig pointer={pointer} coarse={coarse} running={running} />
      <Field pointer={pointer} running={running} />
      <Core mrrProgress={mrrProgress} ring={ring} today={today} running={running} />
      <Orbiters clients={clients} running={running} />
      {/* Drop bloom and grain below 45 fps; the data UI never waits on any of this. */}
      <PerformanceMonitor bounds={() => [45, 60]} flipflops={2} onDecline={() => setFx(false)} onFallback={() => setFx(false)} />
      {fx ? (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.25} luminanceSmoothing={0.2} />
          <Noise opacity={0.035} />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      ) : (
        <></>
      )}
    </Canvas>
  );
}
