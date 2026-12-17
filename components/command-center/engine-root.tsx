"use client";

import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { frame, type DatasetKey } from "./engine-store";
import { FocusLayer } from "./focus";
import type { SceneData } from "./scene-data";
import { useActivityPulse, type LiveActivity } from "./use-activity";

// Three.js never renders on the server and never blocks a number: the chunk loads after the page data and panels.
const EngineCanvas = dynamic(() => import("./engine-canvas"), { ssr: false });

/** No WebGL, or the scene threw: the still backdrop stays and the page keeps working. */
export class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The Command Center as one continuous space (A5). The canvas is fixed behind the whole page (portalled to
 * <body> so no transformed ancestor can move it); the page scrolls over it. A single scroll listener writes the
 * progress `p` to a plain object for the scene and to `--p` on this element for the DOM, never to React state.
 */
export function EngineRoot({
  scene,
  activity,
  clientNames,
  details,
  children,
}: {
  scene: SceneData;
  activity: LiveActivity[];
  clientNames: Record<string, string>;
  /** The focus sheet's content per dataset (server-rendered). */
  details: Partial<Record<DatasetKey, ReactNode>>;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useActivityPulse(activity, clientNames);
  const reduced = useReducedMotion() ?? false;
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Mount the canvas only after the panels have painted: the 3D is the last thing to load (A12).
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const bento = el.querySelector<HTMLElement>("[data-bento]");
      const vh = window.innerHeight;
      // p = 0 at the top, 1 when the bento's top reaches 15% of the viewport.
      const end = bento ? bento.getBoundingClientRect().top + window.scrollY - 0.15 * vh : vh;
      frame.p = end > 0 ? clamp01(window.scrollY / end) : 1;
      el.style.setProperty("--p", frame.p.toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    const onMove = (e: PointerEvent) => {
      frame.ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      frame.ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      const t = e.target as Element | null;
      frame.pointerInHero = e.pointerType === "mouse" && !!t?.closest("[data-hero]");
    };
    const onLeave = () => void (frame.pointerInHero = false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    const onVis = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      frame.p = 0;
      frame.pointerInHero = false;
    };
  }, []);

  return (
    <div ref={root} id="engine-root" data-engine-root className="relative">
      {/* Still backdrop: shows until the first frame, and for good when WebGL is missing (A12). */}
      <div aria-hidden className={`engine-backdrop pointer-events-none fixed inset-0 -z-[3] transition-opacity duration-700 ${ready && !failed ? "opacity-0" : "opacity-100"}`} />
      {mounted && !failed
        ? createPortal(
            <div aria-hidden className={`fixed inset-0 -z-[2] transition-opacity duration-[900ms] ${ready ? "opacity-100" : "opacity-0"}`}>
              <SceneBoundary onFail={() => setFailed(true)}>
                <EngineCanvas scene={scene} running={visible && !reduced} reduced={reduced} eventSource={root} onReady={() => setReady(true)} />
              </SceneBoundary>
            </div>,
            document.body,
          )
        : null}
      <FocusLayer details={details}>{children}</FocusLayer>
    </div>
  );
}

/**
 * Milestone flourish (A7): when MRR first crosses 25/50/75/100% of the day-90 target on this device, a mono
 * caption types in under the core while the orb flares. The scene fires the event; reduced motion never does.
 */
export function IgnitionCaption() {
  const [text, setText] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const on = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      setShown(0);
    };
    window.addEventListener("engine:ignition", on);
    return () => window.removeEventListener("engine:ignition", on);
  }, []);
  useEffect(() => {
    if (!text) return;
    if (shown < text.length) {
      const id = window.setTimeout(() => setShown((n) => n + 1), 45);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => setText(null), 2400);
    return () => window.clearTimeout(id);
  }, [text, shown]);
  return (
    <p role="status" aria-live="polite" className="tabular mt-2 min-h-5 text-[13px] text-gold">
      {text ? text.slice(0, shown) : null}
    </p>
  );
}
