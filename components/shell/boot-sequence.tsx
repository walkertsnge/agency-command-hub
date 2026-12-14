"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";

const V_LINES = 12;
const H_LINES = 7;

/**
 * First-load boot sequence (< 1.1 s): grid lines draw in, a scan band resolves the panels,
 * the overlay lifts. Any key or click skips it. Never shown under reduced motion, and only
 * once per browser session. Visibility is decided before paint (html[data-boot]); a CSS
 * failsafe hides the overlay after 2.5 s if this script never runs.
 */
export function BootSequence() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el || html.dataset.boot !== "play") return;

    const finish = () => {
      try {
        sessionStorage.setItem("hub.booted", "1");
      } catch {}
      // Keep the reveal stagger's boot offset until panels have finished resolving, so none jump.
      html.dataset.bootHold = "";
      html.dataset.boot = "done";
      window.setTimeout(() => delete html.dataset.bootHold, 1500);
    };

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: finish });
      tl.fromTo(".boot-line", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.42, ease: "power2.out", stagger: 0.018 }, 0)
        .fromTo(".boot-scan", { yPercent: -100 }, { yPercent: 1000, duration: 0.5, ease: "power1.inOut" }, 0.28)
        .fromTo(".boot-scanlines", { opacity: 0 }, { opacity: 1, duration: 0.15 }, 0.28)
        .to(el, { opacity: 0, duration: 0.32, ease: "power2.in" }, 0.72);

      const skip = () => tl.progress(1);
      window.addEventListener("keydown", skip, { once: true });
      window.addEventListener("pointerdown", skip, { once: true });
      return () => {
        window.removeEventListener("keydown", skip);
        window.removeEventListener("pointerdown", skip);
      };
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} aria-hidden className="boot-overlay fixed inset-0 z-[100] bg-bg">
      <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100">
        {Array.from({ length: V_LINES }, (_, i) => {
          const x = ((i + 1) * 100) / (V_LINES + 1);
          return <line key={`v${i}`} className="boot-line" x1={x} x2={x} y1={0} y2={100} pathLength={1} />;
        })}
        {Array.from({ length: H_LINES }, (_, i) => {
          const y = ((i + 1) * 100) / (H_LINES + 1);
          return <line key={`h${i}`} className="boot-line" x1={0} x2={100} y1={y} y2={y} pathLength={1} />;
        })}
      </svg>
      <div className="boot-scanlines absolute inset-0 opacity-0" />
      <div className="boot-scan absolute inset-x-0 top-0 h-[10%]" />
      <p className="tabular absolute bottom-6 left-6 text-[11px] tracking-[0.2em] text-ink-dim">COMMAND HUB · PRESS ANY KEY</p>
    </div>
  );
}
