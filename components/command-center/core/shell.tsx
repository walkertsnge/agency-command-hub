"use client";

import { useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SCENE } from "../palette";
import { approach, emphasisTarget } from "./emphasis";
import { frame } from "../engine-store";
import { GlbShell, SHELL_GLB } from "./shell-glb";
import { useMatcap, useThemeAsset } from "./theme-assets";
import { core } from "./use-core-state";

/** A broken or missing GLB leaves the procedural shell in place. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const BRASS = "#262626"; // graphite (kept the name: the material is the same, the metal changed)

/**
 * Graphite with a pale rim on its edges: a fresnel term added to the emissive in the standard shader.
 * uRim is raised briefly by each activity event (the ribs pulse once).
 */
export function createBrassMaterial() {
  const uniforms = { uRim: { value: 0.6 }, uRimColor: { value: new THREE.Color(SCENE.amber) } };
  const mat = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.85, roughness: 0.35, transparent: true });
  mat.userData.rim = uniforms.uRim;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n  float rimF = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);\n  totalEmissiveRadiance += uRimColor * rimF * uRim;",
      );
  };
  return { mat, uniforms };
}

/**
 * Black sun shell: straight, square-section bars along the 30 edges of an icosahedron, with a heavy faceted joint at
 * each of its 12 vertices. Angular and machined, closer to armour than to a wire cage.
 */
function ribGeometry(radius = 1.6, bar = 0.042) {
  const ico = new THREE.IcosahedronGeometry(radius, 0);
  const edges = new THREE.EdgesGeometry(ico);
  const pos = edges.getAttribute("position");
  const parts: THREE.BufferGeometry[] = [];
  const corners = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i += 2) {
    const a = new THREE.Vector3().fromBufferAttribute(pos, i);
    const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
    // Four radial segments: a square bar, rotated 45° so an edge faces the camera and catches the light.
    parts.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, bar, 4, false));
    for (const v of [a, b]) corners.set(v.toArray().map((n) => n.toFixed(3)).join(","), v);
  }
  for (const v of corners.values()) {
    const joint = new THREE.OctahedronGeometry(bar * 2.6, 0);
    joint.lookAt(v);
    joint.translate(v.x, v.y, v.z);
    parts.push(joint.toNonIndexed());
  }
  ico.dispose();
  edges.dispose();
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  parts.forEach((g) => g.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * The shell (A6): an angular graphite cage around the orb, counter-rotating at 0.02 rad/s (half while
 * attentive). Procedural first; public/theme/core-shell.glb, when present, loads after the first frame and
 * crossfades in over 0.8 s (A12). On perf tier low the procedural ribs use matcap-brass.png if it exists.
 */
export function Shell() {
  const group = useRef<THREE.Group>(null);
  const ribs = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => ribGeometry(), []);
  const brass = useMemo(() => createBrassMaterial(), []);
  const fade = useRef(1);
  const hasGlb = useThemeAsset(SHELL_GLB);
  // The GLB is fetched only after the procedural scene has drawn its first frame (A12 load order).
  const [drawn, setDrawn] = useState(false);
  const matcap = useMatcap("/theme/matcap-brass.png");
  const matcapMat = useMemo(() => (matcap ? new THREE.MeshMatcapMaterial({ matcap, color: "#b0b0b0", transparent: true }) : null), [matcap]);
  useEffect(() => () => matcapMat?.dispose(), [matcapMat]);
  // GLB crossfade: 0 = procedural ribs, 1 = sculpted shell. Rises only once the GLB has mounted.
  const mix = useRef(0);
  const glbIn = useRef(false);
  const rim = useRef(0.6);
  useEffect(
    () => () => {
      geo.dispose();
      brass.mat.dispose();
    },
    [geo, brass],
  );
  const lastT = useRef(0);

  useFrame((_, delta) => {
    if (!drawn) setDrawn(true);
    const dt = Math.min(delta, 0.1);
    // Counter-rotation advances with engine time only (it stops when the scene or motion stops).
    if (group.current) group.current.rotation.y -= 0.02 * core.shellSpeed * (core.t - lastT.current);
    lastT.current = core.t;
    fade.current = approach(fade.current, emphasisTarget(["revenue", "plan"]).opacity, dt);
    // Reached through the mesh, not the memoised material.
    rim.current = (0.45 + 1.6 * core.shellPulse + 0.8 * core.flare) * (0.5 + 0.5 * core.intensity);
    mix.current = glbIn.current ? (frame.reduced ? 1 : Math.min(1, mix.current + dt / 0.8)) : 0;
    if (ribs.current) {
      const low = frame.perf === "low" && matcapMat !== null && !glbIn.current;
      drawRibs(ribs.current, low ? matcapMat! : brass.mat, brass.uniforms.uRim, rim.current, fade.current * (1 - mix.current), mix.current < 1);
    }
  });

  return (
    <group ref={group} rotation={[0.35, 0, 0.12]}>
      <mesh ref={ribs} geometry={geo} material={brass.mat} />
      {hasGlb && drawn ? (
        <Quiet>
          <Suspense fallback={null}>
            <GlbMount mounted={glbIn}>
              <GlbShell mix={mix} rim={rim} opacity={fade} />
            </GlbMount>
          </Suspense>
        </Quiet>
      ) : null}
    </group>
  );
}

/** Marks the GLB as in the scene (its Suspense has resolved), which starts the crossfade. */
function GlbMount({ mounted, children }: { mounted: { current: boolean }; children: ReactNode }) {
  useEffect(() => setFlag(mounted, true), [mounted]);
  return children;
}

/** Per-frame writes to the ribs, kept outside the component so the compiler sees no hook value mutated. */
function drawRibs(mesh: THREE.Mesh, mat: THREE.Material, rimU: { value: number }, rim: number, opacity: number, visible: boolean) {
  if (mesh.material !== mat) mesh.material = mat;
  rimU.value = rim;
  mat.opacity = opacity;
  mesh.visible = visible;
}

function setFlag(flag: { current: boolean }, on: boolean) {
  flag.current = on;
  return () => {
    flag.current = false;
  };
}
