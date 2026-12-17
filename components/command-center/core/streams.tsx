"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { engine, frame } from "../engine-store";
import type { SceneClient } from "../scene-data";
import { approach, clientKeys, emphasisTarget } from "./emphasis";
import { nodeState } from "./nodes";
import { streamsFor, type StreamPlan } from "./stream-plan";
import { core } from "./use-core-state";

/**
 * Value streams (A8): particles flowing from each paying or about-to-pay client into the orb. Faster means more
 * value. One THREE.Points for every stream; per-client position, colour, opacity and flow offset live in a small
 * float DataTexture (row 0: xyz + opacity, row 1: rgb + offset) that the vertex shader reads by client index.
 * Until M4 the value is the client's package price (the legend says so); later the subscription's monthly_cents.
 * Prospects, parked and lost clients have no stream: nothing is flowing yet, so nothing is drawn.
 */

type Stream = StreamPlan & { keys: ReturnType<typeof clientKeys> };

function buildGeometry(streams: Stream[]) {
  const total = streams.reduce((n, s) => n + s.count, 0);
  const position = new Float32Array(total * 3); // unused by the shader; three needs it for the draw count
  const aClient = new Float32Array(total);
  const aPhase = new Float32Array(total);
  const aGlow = new Float32Array(total); // head 1, tail fading; bursts and plain 0.7
  const aHalf = new Float32Array(total); // dropped on the low tier (50% particles)
  let i = 0;
  streams.forEach((s, k) => {
    for (let j = 0; j < s.count; j++, i++) {
      aClient[i] = k;
      aHalf[i] = j % 2;
      if (s.kind === 0) {
        const comet = Math.floor(j / 4);
        const tail = j % 4;
        aPhase[i] = comet / (s.count / 4) - tail * 0.012;
        aGlow[i] = [1, 0.55, 0.32, 0.18][tail];
        aHalf[i] = comet % 2; // drop whole comets, never half a tail
      } else if (s.kind === 2) {
        const burst = Math.floor(j / 3);
        aPhase[i] = burst / Math.ceil(s.count / 3) + (j % 3) * 0.018;
        aGlow[i] = 0.75;
        aHalf[i] = burst % 2;
      } else {
        aPhase[i] = j / s.count;
        aGlow[i] = 0.7;
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("aClient", new THREE.BufferAttribute(aClient, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(aPhase, 1));
  g.setAttribute("aGlow", new THREE.BufferAttribute(aGlow, 1));
  g.setAttribute("aHalf", new THREE.BufferAttribute(aHalf, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
  return g;
}

const vertexShader = /* glsl */ `
  uniform sampler2D uData;
  uniform float uSize;
  uniform float uLow;
  uniform float uTwist;
  attribute float aClient;
  attribute float aPhase;
  attribute float aGlow;
  attribute float aHalf;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 a = texelFetch(uData, ivec2(int(aClient), 0), 0); // node position, opacity
    vec4 b = texelFetch(uData, ivec2(int(aClient), 1), 0); // colour, flow offset
    float t = fract(aPhase + b.a);
    // Quadratic Bézier node → orb centre; the control point is lifted 0.6 and twisted in the orbit direction.
    vec3 p0 = a.xyz;
    vec3 mid = p0 * 0.5;
    float c = cos(uTwist), s = sin(uTwist);
    vec3 ctrl = vec3(mid.x * c - mid.z * s, mid.y + 0.6, mid.x * s + mid.z * c);
    float u = 1.0 - t;
    vec3 pos = u * u * p0 + 2.0 * u * t * ctrl;
    // Fade in over the first 10%; absorbed at the orb: shrinks to nothing and brightens.
    float absorb = smoothstep(0.82, 1.0, t);
    vAlpha = a.w * aGlow * smoothstep(0.0, 0.1, t) * (1.0 + 1.5 * smoothstep(0.6, 0.92, t));
    vColor = b.rgb;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float keep = 1.0 - uLow * aHalf;
    gl_PointSize = uSize * (0.55 + 0.45 * aGlow) * (1.0 - absorb) * keep / -mv.z;
  }`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * vAlpha * soft * 1.6, 1.0);
    #include <colorspace_fragment>
  }`;

const BURST = 1.5; // seconds at 3× after an activity pulse

export function Streams({ clients, reduced }: { clients: SceneClient[]; reduced: boolean }) {
  const streams = useMemo<Stream[]>(() => streamsFor(clients).map((p) => ({ ...p, keys: clientKeys(p.client) })), [clients]);
  const geometry = useMemo(() => buildGeometry(streams), [streams]);
  const data = useMemo(() => {
    const tex = new THREE.DataTexture(new Float32Array(Math.max(1, streams.length) * 2 * 4), Math.max(1, streams.length), 2, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    return tex;
  }, [streams.length]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uData: { value: null }, uSize: { value: 60 }, uLow: { value: 0 }, uTwist: { value: (25 * Math.PI) / 180 } },
      }),
    [],
  );
  const points = useRef<THREE.Points>(null);
  const state = useRef({ offset: new Float32Array(0), fade: new Float32Array(0) });

  useEffect(() => {
    state.current = { offset: new Float32Array(streams.length), fade: new Float32Array(streams.length).fill(1) };
  }, [streams]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => data.dispose(), [data]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((three, delta) => {
    const mesh = points.current;
    if (!mesh || streams.length === 0) return;
    const dt = Math.min(delta, 0.1);
    const mat = mesh.material as THREE.ShaderMaterial;
    mat.uniforms.uData.value = data;
    mat.uniforms.uLow.value = frame.perf === "low" ? 1 : 0;
    // Point size in world units (a head is ~0.14 across), projected for this camera and canvas.
    const cam = three.camera as THREE.PerspectiveCamera;
    mat.uniforms.uSize.value = (0.14 * three.size.height * three.viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    writeStreams(data, streams, state.current, dt, reduced);
  });

  if (streams.length === 0) return null;
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={2} />;
}

const col = new THREE.Color();

/** Fills the stream texture for this frame (module level: it mutates the texture and flow state). */
function writeStreams(tex: THREE.DataTexture, streams: Stream[], st: { offset: Float32Array; fade: Float32Array }, dt: number, reduced: boolean) {
  const px = tex.image.data as Float32Array;
  const w = tex.image.width;
  const { hovered, focused, hoveredClient } = engine.get();
  const active = focused ?? hovered;
  streams.forEach((s, k) => {
    const slot = nodeState.byId.get(s.client.id);
    if (slot != null && nodeState.pos.length >= slot * 3 + 3) {
      px[k * 4] = nodeState.pos[slot * 3];
      px[k * 4 + 1] = nodeState.pos[slot * 3 + 1];
      px[k * 4 + 2] = nodeState.pos[slot * 3 + 2];
    }
    // Emphasis: a hovered node's stream stays 100% and the others drop to 35%; Revenue lights gold streams
    // fully and Won/Building at 50%; otherwise the panel rule (A10).
    let target: number;
    if (hoveredClient) target = hoveredClient === s.client.id ? 1 : 0.35;
    else if (active === "revenue" && s.kind !== 0) target = s.client.stage === "won" || s.client.stage === "building" ? 0.5 : emphasisTarget(s.keys).opacity;
    else target = emphasisTarget(s.keys).opacity;
    st.fade[k] = approach(st.fade[k] ?? 1, target, dt);
    px[k * 4 + 3] = s.level * st.fade[k];

    // Flow: offsets accumulate so a speed change never jumps; 3× for 1.5 s after this client's activity pulse.
    const since = core.flashes.has(s.client.id) ? core.t - core.flashes.get(s.client.id)! : Infinity;
    const burst = since < BURST ? 3 : 1;
    if (!reduced) st.offset[k] = (st.offset[k] + s.speed * burst * dt) % 1;
    col.set(s.color);
    const o = (w + k) * 4;
    px[o] = col.r;
    px[o + 1] = col.g;
    px[o + 2] = col.b;
    px[o + 3] = st.offset[k] ?? 0;
  });
  tex.needsUpdate = true;
}
