"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { engine, type DatasetKey } from "../engine-store";

/** Fallback line icons, 18px, currentColor; replaced by Part B's /theme/icons/<key>.svg when the set is present. */
const GLYPH: Record<DatasetKey, ReactNode> = {
  plan: (
    <>
      <circle cx="9" cy="9" r="6.5" />
      <path d="M9 2.5v3M9 9l3-2" />
    </>
  ),
  revenue: <path d="M3 14.5h12M5 12V8.5M9 12V5.5M13 12V3.5" />,
  today: (
    <>
      <rect x="3" y="3.5" width="12" height="11" rx="2" />
      <path d="m6.5 9.2 1.8 1.8 3.4-3.6" />
    </>
  ),
  pipeline: <path d="M3 4h12l-4.5 5.2V14l-3-1.5V9.2z" />,
  outreach: (
    <>
      <path d="M5 15V3.5h8V15M3 15h12" />
      <path d="M10.5 9.5h.01" />
    </>
  ),
  builds: <path d="M9 2.8 15 6 9 9.2 3 6zM3 9l6 3.2L15 9M3 12l6 3.2 6-3.2" />,
  health: <path d="M2.5 9.5h3l1.5-4 3 8 1.5-4h4" />,
  activity: <path d="M3 5h12M3 9h8M3 13h10" />,
};

let iconSet: Promise<boolean> | null = null;
/** Probes the Part B icon set once per page (one file stands for the set). */
function hasIconSet() {
  iconSet ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = "/theme/icons/plan.svg";
  });
  return iconSet;
}

export function PanelIcon({ dataset }: { dataset: DatasetKey }) {
  const [art, setArt] = useState(false);
  useEffect(() => {
    let live = true;
    void hasIconSet().then((ok) => live && setArt(ok));
    return () => {
      live = false;
    };
  }, []);
  if (art) {
    const url = `url(/theme/icons/${dataset}.svg)`;
    return (
      <span
        aria-hidden
        className="panel-icon inline-block size-[18px] shrink-0 bg-current text-ink-dim"
        style={{
          maskImage: url,
          WebkitMaskImage: url,
          maskSize: "contain",
          maskRepeat: "no-repeat",
        }}
      />
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 18"
      className="panel-icon size-[18px] shrink-0 text-ink-dim"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPH[dataset]}
    </svg>
  );
}

/**
 * A bento panel (A9/A10): a frosted-glass article that is a lens on one part of the engine. Hovering it lights
 * that part of the core (engine store), the cursor drives the sheen and, where allowed, a small tilt.
 */
export function EnginePanel({
  dataset,
  title,
  meta,
  i = 0,
  className,
  strip = false,
  anchorId,
  children,
}: {
  dataset: DatasetKey;
  title: string;
  meta?: ReactNode;
  i?: number;
  className?: string;
  /** One line (the activity ticker): header and content side by side. */
  strip?: boolean;
  /** An in-page anchor (the rail's alerts link lands on Client health). */
  anchorId?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const raf = useRef(0);
  const hid = useId();

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <article
      ref={ref}
      id={anchorId}
      tabIndex={anchorId ? -1 : undefined}
      data-panel={dataset}
      aria-labelledby={hid}
      style={{ "--i": i } as CSSProperties}
      className={cn("panel panel-interactive engine-panel reveal flex", strip ? "min-h-12 items-center gap-4 px-5 py-2" : "flex-col p-5", className)}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") engine.set({ hovered: dataset });
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        if (engine.get().hovered === dataset) engine.set({ hovered: null });
        const el = ref.current;
        if (el) {
          el.style.setProperty("--rx", "0deg");
          el.style.setProperty("--ry", "0deg");
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const el = ref.current;
        if (!el) return;
        const { clientX, clientY } = e;
        cancelAnimationFrame(raf.current);
        raf.current = requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          const x = (clientX - r.left) / r.width;
          const y = (clientY - r.top) / r.height;
          el.style.setProperty("--mx", `${x * 100}%`);
          el.style.setProperty("--my", `${y * 100}%`);
          el.style.setProperty("--rx", `${(0.5 - y) * 5}deg`);
          el.style.setProperty("--ry", `${(x - 0.5) * 5}deg`);
        });
      }}
    >
      <header className={cn("flex items-center gap-2.5", !strip && "mb-4")}>
        <PanelIcon dataset={dataset} />
        <h2 id={hid} className="shrink-0 text-[15px] font-medium text-ink">
          {title}
        </h2>
        {meta && !strip ? <span className="tabular ml-auto truncate text-right text-[12px] text-ink-dim">{meta}</span> : null}
      </header>
      {children}
    </article>
  );
}

/** A row about one client: hovering it lights that client's node and stream in the core (A10). */
export function ClientRow({ clientId, className, children }: { clientId: string; className?: string; children: ReactNode }) {
  return (
    <li
      className={className}
      onPointerEnter={(e) => e.pointerType === "mouse" && engine.set({ hoveredClient: clientId })}
      onPointerLeave={() => engine.get().hoveredClient === clientId && engine.set({ hoveredClient: null })}
      onFocus={() => engine.set({ hoveredClient: clientId })}
      onBlur={() => engine.get().hoveredClient === clientId && engine.set({ hoveredClient: null })}
    >
      {children}
    </li>
  );
}
