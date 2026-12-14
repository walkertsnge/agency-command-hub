"use client";

import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { HeroSceneProps, PointerState } from "./hero-scene";

// Three.js never renders on the server and never blocks the figures: it loads after them.
const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false });

/** No WebGL, or the scene crashed: keep the static backdrop and the page working. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type HeroProps = Pick<HeroSceneProps, "clients" | "mrrProgress" | "ring" | "today"> & { children: ReactNode; className?: string };

/**
 * Command Center hero: the 3D field behind the page's own overlay (title, figures).
 * A static CSS backdrop shows until the scene's first frame, and whenever WebGL is missing.
 * Rendering stops when the hero is scrolled away or the tab is hidden; reduced motion gets one still frame.
 */
export function Hero({ clients, mrrProgress, ring, today, children, className }: HeroProps) {
  const root = useRef<HTMLElement>(null);
  const pointer = useRef<PointerState>({ inside: false });
  const reduced = useReducedMotion() ?? false;
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [coarse, setCoarse] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    const vis = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", vis);
    const mq = matchMedia("(pointer: coarse)");
    const onMq = () => setCoarse(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      mq.removeEventListener("change", onMq);
    };
  }, []);

  return (
    <section
      ref={root}
      aria-label="Command Center overview"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") pointer.current.inside = true;
      }}
      onPointerLeave={() => {
        pointer.current.inside = false;
      }}
      className={cn("hero relative isolate border-b border-line", className)}
    >
      <div aria-hidden className="hero-backdrop absolute inset-0 -z-10 overflow-hidden">
        <SceneBoundary>
          <div className={cn("absolute inset-0 transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")}>
            <HeroScene
              clients={clients}
              mrrProgress={mrrProgress}
              ring={ring}
              today={today}
              running={inView && pageVisible && !reduced}
              coarse={coarse}
              pointer={pointer}
              eventSource={root}
              onReady={() => setReady(true)}
            />
          </div>
        </SceneBoundary>
        <div className="hero-scrim pointer-events-none absolute inset-0" />
      </div>
      {children}
    </section>
  );
}
