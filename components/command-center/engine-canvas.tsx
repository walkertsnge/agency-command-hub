"use client";

import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import type { BloomEffect, DepthOfFieldEffect } from "postprocessing";
import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Engine } from "./core/engine";
import { Floor } from "./core/floor";
import { clientKeys } from "./core/emphasis";
import { CORE_Y } from "./core/layout";
import { nodeState } from "./core/nodes";
import { ORB_CENTER } from "./core/use-core-state";
import { Sky } from "./core/sky";
import { engine, useEngine, type DatasetKey } from "./engine-store";
import { frame } from "./engine-store";
import { SCENE } from "./palette";
import type { SceneData } from "./scene-data";

export type EngineCanvasProps = {
  scene: SceneData;
  /** false: render one frame and stop (tab hidden or reduced motion). */
  running: boolean;
  reduced: boolean;
  /** The element that receives pointer events (the page sits above the canvas). */
  eventSource: RefObject<HTMLElement | null>;
  onReady: () => void;
  /** Drawn inside a box (the styleguide) instead of fixed behind the page: no column offset, pointer relative to the box. */
  contained?: boolean;
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // --ease-in-out, close enough
const MAX_YAW = (6 * Math.PI) / 180;
const MAX_PITCH = (3 * Math.PI) / 180;

/** When the scene last ran at the ambient cap: those 30 fps are chosen, so they must not count as a slow machine. */
let ambientAt = -Infinity;

/**
 * Frame driver (A12): up to 60 fps, 30 once scrolled past the hero (ambient), and one frame when not running.
 * DPR follows the perf tier.
 */
function Driver({ running }: { running: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const advance = useThree((s) => s.advance);
  const setDpr = useThree((s) => s.setDpr);
  useEffect(() => {
    invalidate();
    if (!running) return;
    let raf = 0;
    let last = 0;
    let dpr = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const ambient = frame.p >= 1 && frame.sheetLeft == null;
      if (ambient) ambientAt = t;
      const fps = ambient ? 30 : 60;
      const want = ambient || frame.perf === "low" ? 1 : Math.min(1.5, window.devicePixelRatio);
      if (want !== dpr) setDpr((dpr = want));
      if (t - last < 1000 / (fps + 1)) return;
      last = t;
      // Draw now: invalidate() only books the next refresh, which would halve the frame rate.
      advance(t);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, invalidate, advance, setDpr]);
  return null;
}

const v = {
  base: new THREE.Vector3(0, 6.4, 18),
  target: new THREE.Vector3(0, CORE_Y - 0.2, 0),
  up: new THREE.Vector3(0, 1, 0),
  off: new THREE.Vector3(),
};

const DEG = Math.PI / 180;
/** Where the camera goes for each dataset in focus (A10): elevation, distance (engine units), and what it looks at. */
const FOCUS_VIEW: Partial<Record<DatasetKey, { elev: number; dist: number; fit?: boolean }>> = {
  alerts: { elev: 30, dist: 6, fit: true },
  plan: { elev: 25, dist: 7 },
  revenue: { elev: 12, dist: 4.5 },
  today: { elev: 30, dist: 6, fit: true },
  pipeline: { elev: 60, dist: 12 },
  outreach: { elev: 30, dist: 14 },
  builds: { elev: 35, dist: 9.2 },
  health: { elev: 30, dist: 6 },
};

const f = { centroid: new THREE.Vector3(), p: new THREE.Vector3(), dir: new THREE.Vector3(), pos: new THREE.Vector3(), target: new THREE.Vector3() };

/** The world point a dataset is about: its nodes' centroid (Today) or the orb; also the DoF focus point. */
export const focusPoint = new THREE.Vector3();

/** Writes the focus camera pose for `key` into pos/target; false when the dataset does not move the camera. */
function focusPose(key: DatasetKey, scale: number, fovDeg: number, pos: THREE.Vector3, target: THREE.Vector3) {
  const view = FOCUS_VIEW[key];
  if (!view) return false;
  target.copy(ORB_CENTER);
  let dist = view.dist;
  if (view.fit) {
    // Fit the bounding sphere of the dataset's nodes (due and overdue for Today).
    const idx = nodeState.slots.map((s, i) => (clientKeys(s.client).includes(key) ? i : -1)).filter((i) => i >= 0);
    if (idx.length) {
      f.centroid.set(0, 0, 0);
      for (const i of idx) f.centroid.add(f.p.fromArray(nodeState.pos, i * 3));
      f.centroid.divideScalar(idx.length);
      let r = 0.6;
      for (const i of idx) r = Math.max(r, f.p.fromArray(nodeState.pos, i * 3).distanceTo(f.centroid));
      target.copy(f.centroid).multiplyScalar(scale).add(ORB_CENTER);
      dist = Math.max(3.5, (r * 1.35) / Math.tan((fovDeg / 2) * DEG));
    }
  }
  const elev = view.elev * DEG + frame.orbit.pitch;
  f.dir.set(Math.sin(frame.orbit.yaw) * Math.cos(elev), Math.sin(elev), Math.cos(frame.orbit.yaw) * Math.cos(elev));
  pos.copy(target).addScaledVector(f.dir, dist * scale);
  return true;
}

/**
 * Camera and framing. The camera eases toward the cursor while it is over the hero (max 6° yaw, 3° pitch) or
 * auto-orbits slowly on touch screens. Scrolling dollies it back 8% and lifts the whole view by 18vh; a view
 * offset keeps the core centred on the content column (or on the space left of the focus sheet).
 */
function Rig({ running, coarse, contained }: { running: boolean; coarse: boolean; contained: boolean }) {
  const yaw = useRef(0);
  const pitch = useRef(0);
  const shiftX = useRef(0);
  const lift = useRef(1);
  const cur = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useFrame((state, delta) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    const t = state.clock.elapsedTime;
    const inside = running && frame.pointerInHero;
    const ty = coarse ? (running ? Math.sin(t * 0.08) * 0.3 : 0) : inside ? frame.ndc.x * MAX_YAW : 0;
    const tp = coarse || !inside ? 0 : -frame.ndc.y * MAX_PITCH;
    yaw.current += (ty - yaw.current) * 0.045;
    pitch.current += (tp - pitch.current) * 0.045;
    const e = easeInOut(frame.p);
    v.off.copy(v.base).sub(v.target).applyAxisAngle(v.up, -yaw.current).multiplyScalar(1 + 0.08 * e);
    v.off.y += pitch.current * 16;
    const { width: w, height: h } = state.size;
    const fov = w < 768 ? 58 : 40;

    // Focus mode flies to the dataset's pose; leaving flies back. One damped lerp both ways (~1.1 s to settle);
    // reduced motion snaps and lets the DOM crossfade.
    const focused = engine.get().focused;
    const scale = 1 - 0.38 * e;
    const wantPos = f.pos.copy(v.target).add(v.off);
    const wantTarget = f.target.copy(v.target);
    const inFocus = !!focused && focusPose(focused, scale, fov, wantPos, wantTarget);
    focusPoint.copy(inFocus ? wantTarget : ORB_CENTER);
    if (!cur.current) cur.current = { pos: wantPos.clone(), target: wantTarget.clone() };
    const k = frame.reduced ? 1 : 1 - Math.exp(-3.6 * Math.min(delta, 0.1));
    cur.current.pos.lerp(wantPos, k);
    cur.current.target.lerp(wantTarget, k);
    cam.position.copy(cur.current.pos);
    cam.lookAt(cur.current.target);
    lift.current += ((focused ? 0 : 1) - lift.current) * k;
    // Centre the core on the content column (the rail takes the left), or left of the focus sheet.
    const content = document.getElementById("content")?.getBoundingClientRect();
    const right = frame.sheetLeft ?? (content ? content.right : w);
    const left = content ? content.left : 0;
    const wantX = contained ? 0 : w / 2 - (left + right) / 2;
    shiftX.current += (wantX - shiftX.current) * 0.08;
    cam.fov = fov;
    cam.setViewOffset(w, h, shiftX.current, 0.18 * h * e * lift.current, w, h);
  });
  return null;
}

/** Mirrors the perf tier on <html data-perf> so the glass blur and the scene agree (A12). */
function setPerf(tier: "high" | "low") {
  frame.perf = tier;
  document.documentElement.dataset.perf = tier;
}

/** Bloom, grain and vignette on the high tier. The low tier draws the scene straight to the screen (spec: none below 45 fps). */
function Effects() {
  const bloom = useRef<BloomEffect>(null);
  const dof = useRef<DepthOfFieldEffect>(null);
  const bokeh = useRef(0);
  const [low, setLow] = useState(false);
  const focused = useEngine((s) => s.focused);
  useFrame((_, delta) => {
    if (low !== (frame.perf === "low")) setLow(frame.perf === "low");
    const e = easeInOut(frame.p);
    if (bloom.current) bloom.current.intensity = 1.35 * (1 - 0.45 * e);
    // Depth of field only in focus, on the high tier: the bokeh opens from 0 to 4 on the dataset.
    bokeh.current += ((focused ? 4 : 0) - bokeh.current) * (1 - Math.exp(-3 * Math.min(delta, 0.1)));
    if (dof.current) {
      dof.current.bokehScale = bokeh.current;
      dof.current.target = focusPoint;
    }
  });
  if (low) return null;
  return (
    <EffectComposer multisampling={0}>
      <Bloom ref={bloom} mipmapBlur intensity={1.35} luminanceThreshold={0.7} luminanceSmoothing={0.15} />
      {focused ? <DepthOfField ref={dof} worldFocusRange={3} bokehScale={0} /> : <></>}
      <Noise opacity={0.05} />
      <Vignette offset={0.2} darkness={0.9} />
    </EffectComposer>
  );
}

export default function EngineCanvas({ scene, running, reduced, eventSource, onReady, contained = false }: EngineCanvasProps) {
  const [coarse] = useState(() => matchMedia("(pointer: coarse)").matches);
  useEffect(() => () => void delete document.documentElement.dataset.perf, []);
  // Every part of the scene reads reduced motion from frame (the focus layer sets it too).
  useEffect(() => setReduced(reduced), [reduced]);

  return (
    <Canvas
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      frameloop="demand"
      flat // as the effects leave it, so both tiers have the same colours
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 6.4, 18], fov: 40, near: 0.1, far: 160 }}
      onCreated={(state) => {
        // The page sits over the canvas: measure the pointer against the viewport (the canvas is full-viewport),
        // and ignore it over panels, the rail and controls so nodes are only hovered through the gaps.
        state.setEvents({
          compute: (event, s) => {
            const over = (event.target as Element | null)?.closest?.("[data-panel], a, button, nav, header, [role=dialog]");
            if (over) s.pointer.set(9, 9);
            else {
              const r = contained ? s.gl.domElement.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
              s.pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
            }
            s.raycaster.setFromCamera(s.pointer, s.camera);
          },
        });
        setPerf("high");
        onReady();
      }}
    >
      <Driver running={running} />
      <color attach="background" args={[SCENE.bg]} />
      <fogExp2 attach="fog" args={[SCENE.veil, 0.045]} />
      <Sky />
      {/* Black sun: almost no ambient fill, so the core is the light source and everything else falls to black. */}
      <hemisphereLight args={[SCENE.veil, SCENE.ember, 0.12]} />
      {/* A faint rim from behind keeps the white core from going flat. */}
      <directionalLight color="#d6d6d6" intensity={0.15} position={[2, 6, -12]} />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={1.1} color="#ffffff" position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#f0f0f0" position={[0, 1.6, -6]} scale={[12, 0.25, 1]} />
      </Environment>
      <Rig running={running} coarse={coarse} contained={contained} />
      <Floor running={running} />
      <Engine scene={scene} running={running} reduced={reduced} />
      <PerformanceMonitor bounds={() => [performance.now() - ambientAt < 4000 ? 20 : 45, 60]} flipflops={2} onDecline={() => setPerf("low")} onIncline={() => setPerf("high")} onFallback={() => setPerf("low")} />
      <Effects />
    </Canvas>
  );
}

function setReduced(on: boolean) {
  frame.reduced = on;
}
