"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { SCENE } from "../palette";

export const SHELL_GLB = "/theme/core-shell.glb";
const RADIUS = 1.6;

/**
 * Part B's sculpted shell (core-shell.glb, meshopt-compressed). Centred and scaled to the procedural cage's
 * radius, its PBR materials keep their maps and gain the same amber rim. `mix` (0..1, read every frame)
 * fades it in while the procedural ribs fade out.
 */
export function GlbShell({ mix, rim, opacity }: { mix: { current: number }; rim: { current: number }; opacity: { current: number } }) {
  const gltf = useGLTF(SHELL_GLB, true, true);
  const uniforms = useMemo(() => ({ uRim: { value: 0.6 }, uRimColor: { value: new THREE.Color(SCENE.amber) } }), []);
  const { root, mats } = useMemo(() => {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    root.position.copy(sphere.center).multiplyScalar(-1);
    const wrap = new THREE.Group();
    wrap.add(root);
    wrap.scale.setScalar(sphere.radius > 0 ? RADIUS / sphere.radius : 1);
    const mats: THREE.Material[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const m = src.clone() as THREE.MeshStandardMaterial;
      m.transparent = true;
      m.opacity = 0;
      m.depthWrite = false;
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;")
          .replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n  float rimF = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);\n  totalEmissiveRadiance += uRimColor * rimF * uRim;",
          );
      };
      mesh.material = m;
      mats.push(m);
    });
    return { root: wrap, mats };
  }, [gltf, uniforms]);

  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);

  useFrame(() => fadeGlb(uniforms.uRim, mats, rim.current, mix.current * opacity.current));

  return <primitive object={root} />;
}

function fadeGlb(rimU: { value: number }, mats: THREE.Material[], rim: number, a: number) {
  rimU.value = rim;
  for (const m of mats) {
    m.opacity = a;
    m.depthWrite = a > 0.98;
  }
}
