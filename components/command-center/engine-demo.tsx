"use client";

import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { DATASET_KEYS, DATASET_LABEL, engine, frame, type DatasetKey } from "./engine-store";
import { SceneBoundary } from "./engine-root";
import type { SceneData } from "./scene-data";

const EngineCanvas = dynamic(() => import("./engine-canvas"), { ssr: false });

/**
 * The engine in a box, for the styleguide: same scene, example data passed in by the page (clearly labelled
 * there), pointer measured against the box. Buttons emulate hovering a panel so the dataset links can be reviewed.
 */
export function EngineDemo({ scene }: { scene: SceneData }) {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion() ?? false;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lit, setLit] = useState<DatasetKey | null>(null);
  // Mount once it nears the viewport; render only while visible (hidden = 0 fps, A12).
  const [seen, setSeen] = useState(false);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      setInView(e.isIntersecting);
      if (e.isIntersecting) setSeen(true);
    }, { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div data-engine-demo>
      <div
        ref={box}
        data-hero
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          frame.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
          frame.ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
          frame.pointerInHero = e.pointerType === "mouse";
        }}
        onPointerLeave={() => void (frame.pointerInHero = false)}
        className="relative isolate h-[480px] overflow-hidden rounded-xl border border-glass-edge bg-bg"
      >
        <div aria-hidden className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
          {seen ? (
            <SceneBoundary onFail={() => setFailed(true)}>
              <EngineCanvas scene={scene} running={inView && !reduced} reduced={reduced} eventSource={box} onReady={() => setReady(true)} contained />
            </SceneBoundary>
          ) : null}
        </div>
        {failed ? <p className="absolute inset-0 grid place-items-center text-ink-dim">The 3D engine needs WebGL, which this browser has turned off.</p> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Light up a dataset">
        {DATASET_KEYS.map((key) => ({ key, label: DATASET_LABEL[key] })).map((d) => (
          <button
            key={d.key}
            type="button"
            aria-pressed={lit === d.key}
            onClick={() => {
              const next = lit === d.key ? null : d.key;
              setLit(next);
              engine.set({ hovered: next });
            }}
            className="h-9 rounded-pill border border-glass-edge-hi px-3 text-[13px] text-ink-dim transition-colors hover:text-ink aria-pressed:border-amber aria-pressed:bg-amber-soft aria-pressed:text-ink"
          >
            {d.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            const pick = scene.clients.filter((c) => c.stage !== "lost");
            frame.pulses.push(pick.length ? pick[Math.floor(Math.random() * pick.length)].id : null);
          }}
          className="h-9 rounded-pill border border-glass-edge-hi px-3 text-[13px] text-ink-dim transition-colors hover:border-amber/50 hover:text-ink"
        >
          Fire a pulse
        </button>
      </div>
    </div>
  );
}
