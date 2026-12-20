"use client";

import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import * as THREE from "three";
import { STAGE_LABEL } from "@/lib/pipeline";
import { engine, useEngine, type DatasetKey } from "../engine-store";
import { SCENE } from "../palette";
import { SHELL_RADIUS, type SceneClient } from "../scene-data";
import { approach } from "./emphasis";
import { ORBIT_TILT, layoutClients, type Slot } from "./layout";
import { nodeState, valueLabel } from "./nodes";
import { core } from "./use-core-state";

type Line2 = ComponentRef<typeof Line>;
type P3 = [number, number, number];

/*
 * Dataset overlays (A10): what a panel adds to the core while it is hovered or focused. Each one fades in over
 * ~160 ms and out over ~320 ms, and draws only from the rows behind that panel.
 */

const active = () => {
  const s = engine.get();
  return s.focused ?? s.hovered;
};

/** 0 → 1 while `key` is the hovered or focused dataset. */
function useShown(key: DatasetKey) {
  const v = useRef(0);
  useFrame((_, d) => {
    v.current = approach(v.current, active() === key ? 1 : 0, Math.min(d, 0.1));
  });
  return v;
}

const arc = (r: number, from: number, to: number, segments = 48): P3[] =>
  Array.from({ length: segments + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / segments;
    return [Math.cos(a) * r, Math.sin(a) * r, 0];
  });


/** A camera-facing group that follows one node; its children are drawn in screen-aligned node space. */
function AtNode({ index, children, spin = 0 }: { index: number; children: React.ReactNode; spin?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const el = g.current;
    if (!el || nodeState.pos.length < index * 3 + 3) return;
    el.position.fromArray(nodeState.pos, index * 3);
    // The engine group may be scaled; facing the camera only needs the world rotation, which is identity here.
    el.quaternion.copy(camera.quaternion);
    if (spin) el.rotateZ(core.t * spin);
  });
  return <group ref={g}>{children}</group>;
}

function fadeLines(lines: (Line2 | null)[], opacity: number) {
  for (const l of lines) if (l) l.material.opacity = opacity;
}

// ---------------------------------------------------------------------------
// Today: rotating 1px HUD brackets around due and overdue nodes.
// ---------------------------------------------------------------------------
const BRACKET: P3[] = (() => {
  const s = 0.2;
  const k = 0.07;
  const pts: P3[] = [];
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    pts.push([x * s, y * s, 0], [x * s - x * k, y * s, 0], [x * s, y * s, 0], [x * s, y * s - y * k, 0]);
  }
  return pts;
})();

function DueBrackets({ slots }: { slots: Slot[] }) {
  const shown = useShown("today");
  const lines = useRef<(Line2 | null)[]>([]);
  const due = slots.filter((s) => s.client.due);
  useFrame(() => fadeLines(lines.current, shown.current));
  return (
    <>
      {due.map((s, k) => (
        <AtNode key={s.client.id} index={s.index} spin={0.6}>
          <Line
            ref={(l) => void (lines.current[k] = l)}
            points={BRACKET}
            segments
            color={s.client.due === "overdue" ? SCENE.danger : SCENE.warn}
            lineWidth={1}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </AtNode>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Pipeline: an arc per stage along the outer two shells, with a mono count label.
// ---------------------------------------------------------------------------
function StageArcs({ slots }: { slots: Slot[] }) {
  const shown = useShown("pipeline");
  const pipelineOn = useEngine((s) => (s.focused ?? s.hovered) === "pipeline");
  const lines = useRef<(Line2 | null)[]>([]);
  const spin = useRef<(THREE.Group | null)[]>([]);
  const arcs = useMemo(() => {
    const out: { key: string; shell: "outer" | "far"; r: number; speed: number; from: number; to: number; label: string; count: number }[] = [];
    for (const shell of ["outer", "far"] as const) {
      const on = slots.filter((s) => s.shell === shell);
      const stages = [...new Set(on.map((s) => s.client.stage))];
      const gap = on.length > 1 ? (Math.PI * 2) / on.length : Math.PI / 3;
      for (const stage of stages) {
        const mine = on.filter((s) => s.client.stage === stage);
        const a = Math.min(...mine.map((s) => s.a0));
        const b = Math.max(...mine.map((s) => s.a0));
        out.push({ key: `${shell}-${stage}`, shell, r: SHELL_RADIUS[shell] + 0.28, speed: mine[0].speed, from: a - gap * 0.3, to: b + gap * 0.3, label: STAGE_LABEL[stage], count: mine.length });
      }
    }
    return out;
  }, [slots]);
  useFrame(() => {
    fadeLines(lines.current, shown.current * 0.8);
    arcs.forEach((a, k) => {
      const g = spin.current[k];
      if (g) g.rotation.y = -core.t * a.speed;
    });
  });
  return (
    <group rotation-x={ORBIT_TILT}>
      {arcs.map((a, k) => {
        const mid = (a.from + a.to) / 2;
        return (
          <group key={a.key} ref={(g) => void (spin.current[k] = g)}>
            <group rotation-x={Math.PI / 2}>
              <Line ref={(l) => void (lines.current[k] = l)} points={arc(a.r, a.from, a.to)} color={SCENE.amber} lineWidth={1} transparent opacity={0} depthWrite={false} />
            </group>
            {pipelineOn ? (
              <Html position={[Math.cos(mid) * (a.r + 0.35), 0, Math.sin(mid) * (a.r + 0.35)]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
                <span className="hud-label whitespace-nowrap text-ink">
                  {a.label} <span className="text-amber">{a.count}</span>
                </span>
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Builds: a progress arc (checklist %) around each node on the middle shell.
// Health: an uptime ring of 30 segments around each live node, filled by 30-day uptime (95% empty, 100% full,
// the same scale as the panel's bar; there is no day-by-day history to colour single days).
// ---------------------------------------------------------------------------
const RING_R = 0.17;

function ProgressArcs({ slots, dataset }: { slots: Slot[]; dataset: "builds" | "health" }) {
  const shown = useShown(dataset);
  const lines = useRef<(Line2 | null)[]>([]);
  const list = slots.filter((s) => (dataset === "builds" ? s.shell === "middle" : s.shell === "inner"));
  const track = useMemo(() => arc(RING_R, 0, Math.PI * 2, 60), []);
  useFrame(() => fadeLines(lines.current, shown.current));
  return (
    <>
      {list.map((s, k) => {
        const c = s.client;
        const value = dataset === "builds" ? c.checklistPct : c.uptimePct == null ? null : Math.max(0, Math.min(1, (c.uptimePct - 95) / 5));
        const color = dataset === "builds" ? SCENE.amber : SCENE.ok;
        const fill = value == null ? null : arc(RING_R, Math.PI / 2, Math.PI / 2 - Math.max(0.001, value) * Math.PI * 2, 60);
        return (
          <AtNode key={c.id} index={s.index}>
            <Line ref={(l) => void (lines.current[k * 2] = l)} points={track} color={SCENE.faint} lineWidth={1} transparent opacity={0} depthWrite={false} dashed={dataset === "health"} dashSize={(Math.PI * 2 * RING_R) / 30 - 0.006} gapSize={0.006} />
            {fill ? <Line ref={(l) => void (lines.current[k * 2 + 1] = l)} points={fill} color={color} lineWidth={1.5} transparent opacity={0} depthWrite={false} /> : null}
          </AtNode>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Outreach: one spark per door walked this week, drifting in from the far edge toward the prospect shell;
// conversations and sit-downs leave longer trails.
// ---------------------------------------------------------------------------
const SPARK_MAX = 240;

function Sparks({ outreach }: { outreach: { doors: number; conversations: number; sitdowns: number } | null }) {
  const shown = useShown("outreach");
  const points = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const doors = Math.min(outreach?.doors ?? 0, SPARK_MAX);
    const talks = Math.min(outreach?.conversations ?? 0, SPARK_MAX - doors);
    const sits = Math.min(outreach?.sitdowns ?? 0, SPARK_MAX - doors - talks);
    const kinds = [...Array(doors).fill(0), ...Array(talks).fill(1), ...Array(sits).fill(2)] as number[];
    // Each spark is drawn with a trail of copies behind it: 1 for a door, 4 for a conversation, 7 for a sit-down.
    const trail = [1, 4, 7];
    const total = kinds.reduce((n, k) => n + trail[k], 0);
    const seed = new Float32Array(total * 3); // angle, phase, trail step
    let i = 0;
    kinds.forEach((k, j) => {
      const angle = (j * 2.399963) % (Math.PI * 2); // golden angle: even, stable spread
      const phase = (j * 0.618034) % 1;
      for (let t = 0; t < trail[k]; t++, i++) seed.set([angle, phase, t], i * 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
    return g;
  }, [outreach]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(SCENE.amber) }, uFrom: { value: 11 }, uTo: { value: SHELL_RADIUS.far }, uTilt: { value: ORBIT_TILT } },
        vertexShader: /* glsl */ `
          uniform float uT; uniform float uFrom; uniform float uTo; uniform float uTilt;
          attribute vec3 aSeed;
          varying float vA;
          void main() {
            float t = fract(aSeed.y + uT * 0.08 - aSeed.z * 0.012);
            float r = mix(uFrom, uTo, t);
            vec3 p = vec3(cos(aSeed.x) * r, 0.0, sin(aSeed.x) * r);
            p = vec3(p.x, p.y * cos(uTilt) - p.z * sin(uTilt), p.y * sin(uTilt) + p.z * cos(uTilt));
            vA = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t)) * (1.0 - aSeed.z * 0.12);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = 90.0 / -mv.z;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uOpacity;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(uColor * vA * uOpacity * smoothstep(0.5, 0.0, d), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const p = points.current;
    if (!p) return;
    const m = p.material as THREE.ShaderMaterial;
    m.uniforms.uT.value = core.t;
    m.uniforms.uOpacity.value = shown.current;
    p.visible = shown.current > 0.01;
  });
  if (!outreach || outreach.doors + outreach.conversations + outreach.sitdowns === 0) return null;
  return <points ref={points} geometry={geo} material={material} frustumCulled={false} />;
}

// ---------------------------------------------------------------------------
// Activity: nodes touched in the last 24 hours pulse once, in sequence, when the panel is hovered.
// ---------------------------------------------------------------------------
function ActivitySequence({ clients }: { clients: SceneClient[] }) {
  const on = useEngine((s) => (s.focused ?? s.hovered) === "activity");
  useEffect(() => {
    if (!on) return;
    const touched = clients.filter((c) => c.touchedAt).sort((a, b) => Date.parse(a.touchedAt!) - Date.parse(b.touchedAt!));
    const timers = touched.map((c, k) => window.setTimeout(() => core.flashes.set(c.id, core.t), k * 180));
    return () => timers.forEach(clearTimeout);
  }, [on, clients]);
  return null;
}

// ---------------------------------------------------------------------------
// HUD labels: ▲/■ tags on due nodes (Today) and on nodes with alerts (Client health) while hovered; in focus,
// the top 12 nodes of the dataset by value get a micro-label on a 1px leader line.
// ---------------------------------------------------------------------------
const DATASET_FILTER: Partial<Record<DatasetKey, (c: SceneClient) => boolean>> = {
  alerts: (c) => !!c.alert,
  revenue: (c) => c.stage === "live",
  today: (c) => !!c.due,
  pipeline: (c) => ["lead", "demo_built", "contacted", "sitdown_booked", "proposal_sent"].includes(c.stage),
  outreach: (c) => ["lead", "demo_built", "contacted"].includes(c.stage),
  builds: (c) => c.stage === "won" || c.stage === "building",
  health: (c) => c.stage === "live",
  activity: (c) => !!c.touchedAt,
};

function rank(c: SceneClient) {
  return (c.stage === "live" ? (c.monthlyCents ?? 0) * 12 : 0) + (c.buildCents ?? 0);
}

function labelFor(c: SceneClient, key: DatasetKey) {
  switch (key) {
    case "revenue":
      return { text: c.name, value: valueLabel(c), gold: true };
    case "alerts":
      return { text: c.name, value: c.alert === "danger" ? "■ act now" : "▲ watch", tone: c.alert === "danger" ? "text-danger" : "text-warn" };
    case "today":
      return { text: c.name, value: c.due === "overdue" ? "■ overdue" : "▲ today", tone: c.due === "overdue" ? "text-danger" : "text-warn" };
    case "builds":
      return { text: c.name, value: c.checklistPct == null ? "no checklist" : `${Math.round(c.checklistPct * 100)}%` };
    case "health":
      return { text: c.name, value: c.alert ? (c.alert === "danger" ? "■ alert" : "▲ alert") : c.uptimePct == null ? "uptime: no data" : `${c.uptimePct}%`, tone: c.alert === "danger" ? "text-danger" : c.alert ? "text-warn" : undefined };
    default:
      return { text: c.name, value: STAGE_LABEL[c.stage] };
  }
}

function HudLabels({ slots }: { slots: Slot[] }) {
  const focused = useEngine((s) => s.focused);
  const hovered = useEngine((s) => s.hovered);
  const list = useMemo(() => {
    if (focused && DATASET_FILTER[focused]) {
      return slots
        .filter((s) => DATASET_FILTER[focused]!(s.client))
        .sort((a, b) => rank(b.client) - rank(a.client))
        .slice(0, 12)
        .map((s) => ({ s, l: labelFor(s.client, focused), leader: true }));
    }
    if (hovered === "today") return slots.filter((s) => s.client.due).slice(0, 12).map((s) => ({ s, l: labelFor(s.client, "today"), leader: false }));
    if (hovered === "health") return slots.filter((s) => s.client.alert).slice(0, 12).map((s) => ({ s, l: labelFor(s.client, "health"), leader: false }));
    return [];
  }, [slots, focused, hovered]);
  return (
    <>
      {list.map(({ s, l, leader }) => (
        <AtNode key={s.client.id} index={s.index}>
          <Html position={leader ? [0.42, 0.42, 0] : [0, 0.3, 0]} center={!leader} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
            <div className={leader ? "relative -translate-y-full" : undefined}>
              {leader ? <span aria-hidden className="absolute top-full left-0 block h-px w-6 origin-left rotate-[135deg] bg-ink-dim" /> : null}
              <p className="hud-label whitespace-nowrap">
                {leader ? <span className="text-ink">{l.text} </span> : null}
                {l.value ? <span className={"gold" in l && l.gold ? "text-gold" : ("tone" in l && l.tone) || "text-ink-dim"}>{l.value}</span> : null}
              </p>
            </div>
          </Html>
        </AtNode>
      ))}
    </>
  );
}

/** Everything a hovered or focused panel adds to the engine. */
export function Overlays({ clients, outreach }: { clients: SceneClient[]; outreach: { doors: number; conversations: number; sitdowns: number } | null }) {
  // Same layout as the nodes (deterministic), so overlays line up with nodeState indices.
  const slots = useMemo(() => layoutClients(clients), [clients]);
  return (
    <>
      <DueBrackets slots={slots} />
      <StageArcs slots={slots} />
      <ProgressArcs slots={slots} dataset="builds" />
      <ProgressArcs slots={slots} dataset="health" />
      <Sparks outreach={outreach} />
      <ActivitySequence clients={clients} />
      <HudLabels slots={slots} />
    </>
  );
}
