"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SCENE } from "../palette";
import { approach, emphasisTarget } from "./emphasis";
import { core } from "./use-core-state";

const BRASS = "#3a2c18";

/**
 * Brass with an amber rim on its edges: a fresnel term added to the emissive in the standard shader.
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

/** Curved ribs along the edges of an icosahedron (detail 1), bent onto the sphere: the procedural shell. */
function ribGeometry(radius = 1.6, tube = 0.016) {
  const ico = new THREE.IcosahedronGeometry(radius, 1);
  const edges = new THREE.EdgesGeometry(ico);
  const pos = edges.getAttribute("position");
  const parts: THREE.BufferGeometry[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 2) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    const pts = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return new THREE.Vector3().lerpVectors(a, b, t).setLength(radius * (1 + 0.04 * Math.sin(t * Math.PI)));
    });
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, tube, 5, false));
  }
  ico.dispose();
  edges.dispose();
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * The shell (A6): an open cage of dark-brass ribs around the orb, counter-rotating at 0.02 rad/s (half while
 * attentive). Procedural here; public/theme/core-shell.glb replaces it when present (see shell-glb.tsx).
 */
export function Shell({ children }: { children?: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const ribs = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => ribGeometry(), []);
  const brass = useMemo(() => createBrassMaterial(), []);
  const fade = useRef(1);
  useEffect(
    () => () => {
      geo.dispose();
      brass.mat.dispose();
    },
    [geo, brass],
  );
  const lastT = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    // Counter-rotation advances with engine time only (it stops when the scene or motion stops).
    if (group.current) group.current.rotation.y -= 0.02 * core.shellSpeed * (core.t - lastT.current);
    lastT.current = core.t;
    fade.current = approach(fade.current, emphasisTarget(["revenue", "plan"]).opacity, dt);
    // Reached through the mesh, not the memoised material.
    const m = (ribs.current?.material ?? null) as THREE.MeshStandardMaterial | null;
    if (m) {
      (m.userData.rim as { value: number }).value = (0.45 + 1.6 * core.shellPulse + 0.8 * core.flare) * (0.5 + 0.5 * core.intensity);
      m.opacity = fade.current;
    }
  });

  return (
    <group ref={group} rotation={[0.35, 0, 0.12]}>
      {children ?? <mesh ref={ribs} geometry={geo} material={brass.mat} />}
    </group>
  );
}
