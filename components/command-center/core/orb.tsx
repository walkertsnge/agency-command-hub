"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SCENE } from "../palette";
import { approach, emphasisTarget } from "./emphasis";
import { ORB_RADIUS } from "./layout";
import { createOrbMaterial } from "./orb-material";
import { core } from "./use-core-state";

/** A soft radial glow, used when public/theme/core-halo.png is missing. */
function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  // A hard white glare: bright and tight near the sun, then a fast fall-off (harsh light, not a warm glow).
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.12, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.2, "rgba(240,240,240,0.22)");
  grad.addColorStop(0.42, "rgba(160,160,160,0.05)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const REVENUE = ["revenue"] as const;

/**
 * The orb (a white sun), its halo and the light beneath it. Brightness is MRR progress; breathing is today's activity;
 * the iris follows attention (see use-core-state). Data: subscriptions, plan.targets, activity, alerts.
 */
export function Orb({ progress }: { progress: number | null }) {
  const mat = useMemo(() => createOrbMaterial(), []);
  const orb = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Sprite>(null);
  const haloMat = useRef<THREE.SpriteMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const fade = useRef({ opacity: 1, boost: 1 });

  useEffect(() => {
    // Prefer the generated halo texture (Part B) when it exists; the canvas gradient is the fallback.
    const fallback = haloTexture();
    if (haloMat.current) haloMat.current.map = fallback;
    let cancelled = false;
    new THREE.TextureLoader().load(
      "/theme/core-halo.png",
      (tex) => {
        if (cancelled || !haloMat.current) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        haloMat.current.map = tex;
        haloMat.current.needsUpdate = true;
        fallback.dispose();
      },
      undefined,
      () => {},
    );
    return () => {
      cancelled = true;
      mat.dispose();
    };
  }, [mat]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const e = emphasisTarget(REVENUE);
    fade.current.opacity = approach(fade.current.opacity, e.opacity, dt);
    fade.current.boost = approach(fade.current.boost, e.boost, dt);
    if (!orb.current) return;
    const u = (orb.current.material as THREE.ShaderMaterial).uniforms;
    u.uTime.value = core.t;
    u.uIntensity.value = core.intensity * fade.current.boost;
    u.uBreath.value = core.breath;
    u.uIris.value.copy(core.irisDir);
    u.uAlert.value = core.alert;
    u.uFlare.value = core.flare;
    u.uOpacity.value = fade.current.opacity;
    const p = progress ?? 0;
    if (halo.current && haloMat.current) {
      const s = (3.4 + 2.6 * p) * (0.92 + 0.08 * core.breath) * (1 + core.flare * 0.6);
      halo.current.scale.set(s, s, 1);
      haloMat.current.opacity = Math.min(1, (0.35 + 0.65 * core.intensity) * fade.current.opacity);
    }
    // Never dead: the ember light keeps at least 0.3 of its strength.
    if (light.current) light.current.intensity = (10 + 40 * Math.max(0.3, p)) * core.intensity * (0.9 + 0.1 * core.breath);
  });

  return (
    <group>
      <mesh ref={orb} material={mat}>
        <sphereGeometry args={[ORB_RADIUS, 96, 64]} />
      </mesh>
      <sprite ref={halo} renderOrder={-1}>
        <spriteMaterial ref={haloMat} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <pointLight ref={light} color={SCENE.amber} position={[0, -1.4, 0]} intensity={8} distance={14} decay={1.6} />
    </group>
  );
}
