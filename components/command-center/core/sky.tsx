"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { SCENE } from "../palette";

/**
 * The dome behind everything: veil at the horizon, where the fog swallows the floor, fading up to the void. Without
 * it the fogged floor meets a black sky in a hard line. Light only (fog), so it is not a decorative gradient.
 */
export function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uVeil: { value: new THREE.Color(SCENE.veil) }, uBg: { value: new THREE.Color(SCENE.bg) } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uVeil;
          uniform vec3 uBg;
          varying vec3 vDir;
          void main() {
            float up = smoothstep(-0.02, 0.32, vDir.y);
            gl_FragColor = vec4(mix(uVeil, uBg, up), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  return (
    <mesh material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[90, 32, 16]} />
    </mesh>
  );
}
