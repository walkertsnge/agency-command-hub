"use client";

import { motion } from "motion/react";
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { engine, type DatasetKey } from "../engine-store";
import { useFocusApi } from "../focus";
import { PanelIcon } from "./panel-icon";

export { PanelIcon } from "./panel-icon";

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
  const focus = useFocusApi();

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
        {focus ? (
          <button
            type="button"
            data-focus-button
            onClick={(e) => focus.open(dataset, e.currentTarget)}
            className={cn(
              "focus-button tabular shrink-0 rounded-xs px-1.5 text-[12px] text-ink-dim hover:text-amber pointer-coarse:min-h-11",
              (!meta || strip) && "ml-auto",
            )}
          >
            Focus<span className="sr-only"> {title}</span> <span aria-hidden>↗</span>
          </button>
        ) : null}
      </header>
      {children}
      {/* The focus sheet grows out of this box (shared layout). A ghost carries the layout id, so Motion never
          writes an inline transform on the panel itself and the CSS hover lift keeps working. */}
      {focus ? <motion.span aria-hidden layoutId={`panel-${dataset}`} className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-0" /> : null}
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
