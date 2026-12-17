"use client";

import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { STAGE_LABEL } from "@/lib/pipeline";
import { engine, useEngine } from "../engine-store";
import { STAGE_LOOK } from "../palette";
import type { SceneClient } from "../scene-data";
import { approach, clientKeys, emphasisTarget } from "./emphasis";
import { layoutClients, slotPosition, type Slot } from "./layout";
import { core } from "./use-core-state";

/** Live node positions in engine-local space, shared with the streams and the HUD (written every frame). */
export const nodeState = { slots: [] as Slot[], pos: new Float32Array(0), byId: new Map<string, number>() };

const PROSPECT = new Set(["lead", "demo_built", "contacted"]);
const tmp = { v: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), c: new THREE.Color() };

const eur = (cents: number) => new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);

/** What a node's tag says about value: monthly in gold for retainers, the build fee otherwise. */
export function valueLabel(c: SceneClient) {
  if (c.stage === "live" && c.monthlyCents != null) return `${eur(c.monthlyCents)}/mo`;
  if (c.buildCents != null && !PROSPECT.has(c.stage) && c.stage !== "parked") return eur(c.buildCents);
  return null;
}


/** Writes one instanced mesh's matrices and colours for this frame (module level: it mutates the meshes). */
function drawNodes(mesh: THREE.InstancedMesh | null, list: Slot[], size: number, face: boolean, cameraQ: THREE.Quaternion, hoveredClient: string | null, fades: Float32Array, boosts: Float32Array) {
  if (!mesh) return;
  list.forEach((s, k) => {
    const i = s.index;
    const look = STAGE_LOOK[s.client.stage as keyof typeof STAGE_LOOK];
    const flash = core.flashes.has(s.client.id) ? Math.max(0, 1 - (core.t - core.flashes.get(s.client.id)!) / 1.5) : 0;
    const hovered = hoveredClient === s.client.id;
    const scale = size * (hovered ? 1.7 : 1) * (1 + flash * 0.8);
    tmp.v.fromArray(nodeState.pos, i * 3);
    if (face) tmp.q.copy(cameraQ);
    else tmp.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, core.t * 0.6 + i);
    mesh.setMatrixAt(k, tmp.m.compose(tmp.v, tmp.q, tmp.s.setScalar(scale)));
    // Opacity is drawn as brightness on the dark field (instances share one material).
    const level = look.opacity * (fades[i] ?? 1) * (boosts[i] ?? 1) * (hovered ? 1.6 : 1) * (1 + flash * 1.5);
    mesh.setColorAt(k, tmp.c.set(look.color).multiplyScalar(level));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * Client nodes (A6): one per client (Lost excluded) on its stage's shell. Octahedra for clients in play
 * (amber, gold when live), small dots for prospects, hollow rings for parked. One InstancedMesh each, plus an
 * invisible larger one for hovering. Hover brightens the node and shows its HUD tag; click opens the client.
 */
export function Nodes({ clients }: { clients: SceneClient[] }) {
  const router = useRouter();
  const slots = useMemo(() => layoutClients(clients), [clients]);
  const groups = useMemo(() => {
    const octa: Slot[] = [];
    const dots: Slot[] = [];
    const rings: Slot[] = [];
    for (const s of slots) (s.client.stage === "parked" ? rings : PROSPECT.has(s.client.stage) ? dots : octa).push(s);
    return { octa, dots, rings };
  }, [slots]);
  const keys = useMemo(() => slots.map((s) => clientKeys(s.client)), [slots]);
  const octa = useRef<THREE.InstancedMesh>(null);
  const dots = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const hit = useRef<THREE.InstancedMesh>(null);
  const fades = useRef<Float32Array>(new Float32Array(0));
  const boosts = useRef<Float32Array>(new Float32Array(0));

  useEffect(() => {
    nodeState.slots = slots;
    nodeState.pos = new Float32Array(slots.length * 3);
    nodeState.byId = new Map(slots.map((s, i) => [s.client.id, i]));
    fades.current = new Float32Array(slots.length).fill(1);
    boosts.current = new Float32Array(slots.length).fill(1);
    return () => {
      document.body.style.cursor = "";
    };
  }, [slots]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    const { hoveredClient } = engine.get();
    if (nodeState.pos.length !== slots.length * 3) return;
    slots.forEach((s, i) => {
      slotPosition(s, core.t, tmp.v);
      nodeState.pos.set([tmp.v.x, tmp.v.y, tmp.v.z], i * 3);
      const e = emphasisTarget(keys[i]);
      fades.current[i] = approach(fades.current[i], e.opacity, dt);
      boosts.current[i] = approach(boosts.current[i], e.boost, dt);
    });
    drawNodes(octa.current, groups.octa, 1, false, camera.quaternion, hoveredClient, fades.current, boosts.current);
    drawNodes(dots.current, groups.dots, 1, false, camera.quaternion, hoveredClient, fades.current, boosts.current);
    drawNodes(rings.current, groups.rings, 1, true, camera.quaternion, hoveredClient, fades.current, boosts.current);
    if (hit.current) {
      slots.forEach((s, i) => {
        tmp.v.fromArray(nodeState.pos, i * 3);
        hit.current!.setMatrixAt(i, tmp.m.compose(tmp.v, tmp.q.identity(), tmp.s.setScalar(1)));
      });
      hit.current.instanceMatrix.needsUpdate = true;
      hit.current.computeBoundingSphere();
    }
  });

  const slotAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId == null ? null : slots[e.instanceId]);

  return (
    <>
      <instancedMesh ref={octa} args={[undefined, undefined, Math.max(1, groups.octa.length)]} count={groups.octa.length} frustumCulled={false}>
        <octahedronGeometry args={[0.09, 0]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={dots} args={[undefined, undefined, Math.max(1, groups.dots.length)]} count={groups.dots.length} frustumCulled={false}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, Math.max(1, groups.rings.length)]} count={groups.rings.length} frustumCulled={false}>
        <torusGeometry args={[0.07, 0.01, 6, 24]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={hit}
        args={[undefined, undefined, Math.max(1, slots.length)]}
        count={slots.length}
        onPointerOver={(e) => {
          const s = slotAt(e);
          if (!s) return;
          e.stopPropagation();
          engine.set({ hoveredClient: s.client.id });
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          const s = slotAt(e);
          if (s && engine.get().hoveredClient === s.client.id) engine.set({ hoveredClient: null });
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          const s = slotAt(e);
          if (!s) return;
          e.stopPropagation();
          router.push(`/clients/${s.client.slug}`);
        }}
      >
        <sphereGeometry args={[0.3, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </instancedMesh>
      <NodeTag slots={slots} />
    </>
  );
}

/** The HUD tag of the hovered node (from the scene or from a row in a panel): name, stage, value, next action. */
function NodeTag({ slots }: { slots: Slot[] }) {
  const id = useEngine((s) => s.hoveredClient);
  const group = useRef<THREE.Group>(null);
  const i = id ? slots.findIndex((s) => s.client.id === id) : -1;
  useFrame(() => {
    if (group.current && i >= 0 && nodeState.pos.length > i * 3) group.current.position.fromArray(nodeState.pos, i * 3);
  });
  if (i < 0) return null;
  const c = slots[i].client;
  const value = valueLabel(c);
  return (
    <group ref={group}>
      <Html position={[0, 0.34, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
        <div className="w-max max-w-64 rounded-xs border border-glass-edge-hi bg-glass-solid/90 px-2.5 py-1.5 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.9)]">
          <p className="text-[13px] font-medium text-ink">{c.name}</p>
          <p className="hud-label mt-0.5">
            {STAGE_LABEL[c.stage]}
            {value ? (
              <>
                {" · "}
                <span className="text-gold">{value}</span>
              </>
            ) : null}
          </p>
          {c.nextAction ? <p className="mt-0.5 text-[12px] text-ink-dim">Next: {c.nextAction}</p> : null}
        </div>
      </Html>
    </group>
  );
}
