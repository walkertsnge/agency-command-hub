"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PanelIcon } from "./bento/panel-icon";
import { DATASET_KEYS, DATASET_LABEL, engine, frame, useEngine, type DatasetKey } from "./engine-store";

type FocusApi = { open: (key: DatasetKey, opener: HTMLElement | null) => void };
const FocusContext = createContext<FocusApi | null>(null);

/** Panels inside the Command Center get a "Focus" button and a shared layout id; elsewhere (styleguide) they don't. */
export const useFocusApi = () => useContext(FocusContext);

const MAX_ORBIT = (20 * Math.PI) / 180;
const SPRING = { type: "spring", stiffness: 380, damping: 36, mass: 0.9 } as const;
const noop = () => () => {};
const yes = () => true;
const no = () => false;
const isKey = (v: string | null): v is DatasetKey => !!v && (DATASET_KEYS as string[]).includes(v);

/**
 * Focus mode (A10). Clicking a panel's Focus button (or opening ?focus=revenue) docks that panel as a sheet on
 * the right with its full detail, fades the other panels, locks the page scroll and flies the camera to the
 * dataset; the core reframes into the space left of the sheet and everything else in the scene falls to 8%.
 * Leave with Esc, the close button, a click on the empty scene, or Back. Wheel and drag orbit the view ±20°.
 */
export function FocusLayer({ details, children }: { details: Partial<Record<DatasetKey, ReactNode>>; children: ReactNode }) {
  const focused = useEngine((s) => s.focused);
  const reduced = useReducedMotion() ?? false;
  const opener = useRef<HTMLElement | null>(null);

  const sheet = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  // True on the client only: the sheet is portalled into <body>.
  const mounted = useSyncExternalStore(noop, yes, no);

  useEffect(() => {
    frame.reduced = reduced;
  }, [reduced]);

  const open = useCallback((key: DatasetKey, el: HTMLElement | null) => {
    opener.current = el;
    // The styleguide's contained engine: bring it into view before the page locks.
    document.querySelector("[data-engine-demo]")?.scrollIntoView({ block: "start" });
    pushFocus(key);
    engine.set({ focused: key, hovered: null, hoveredClient: null });
  }, []);

  const exit = useCallback((fromHistory = false) => {
    if (!engine.get().focused) return;
    engine.set({ focused: null });
    frame.orbit.yaw = 0;
    frame.orbit.pitch = 0;
    // Back leaves focus by itself. Any other exit rewrites the entry in place rather than going back: an
    // asynchronous Back racing Next's own router traversal could otherwise undo a focus opened right after.
    if (!fromHistory) {
      const url = new URL(window.location.href);
      url.searchParams.delete("focus");
      window.history.replaceState(window.history.state, "", url);
    }
    const back = opener.current;
    requestAnimationFrame(() => back?.focus({ preventScroll: true }));
  }, []);

  // Deep link (?focus=revenue) and Back/Forward.
  useEffect(() => {
    const sync = () => {
      const key = new URL(window.location.href).searchParams.get("focus");
      if (isKey(key)) {
        if (engine.get().focused !== key) {
          opener.current = document.querySelector<HTMLElement>(`[data-panel="${key}"] [data-focus-button]`);
          engine.set({ focused: key, hovered: null });
        }
      } else exit(true);
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [exit]);

  // While focused: Esc exits, the page does not scroll, everything outside the sheet is inert, the panels fade.
  useEffect(() => {
    if (!focused) return;
    const root = document.getElementById("engine-root");
    root?.setAttribute("data-focus", focused);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const inerted = Array.from(document.body.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute("data-focus-layer") && !el.inert);
    inerted.forEach((el) => (el.inert = true));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        exit();
      }
    };
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => close.current?.focus({ preventScroll: true }));
    return () => {
      root?.removeAttribute("data-focus");
      html.style.overflow = overflow;
      inerted.forEach((el) => (el.inert = false));
      window.removeEventListener("keydown", onKey);
    };
  }, [focused, exit]);

  // The core reframes into the space left of the sheet.
  useLayoutEffect(() => {
    if (!focused) {
      frame.sheetLeft = null;
      return;
    }
    const measure = () => {
      const el = sheet.current;
      frame.sheetLeft = el && window.innerWidth >= 768 ? window.innerWidth - el.offsetWidth - 16 : null;
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [focused, mounted]);

  // Orbit: drag or wheel on the empty scene; a click without a drag exits.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const nudge = (dx: number, dy: number) => {
    frame.orbit.yaw = Math.max(-MAX_ORBIT, Math.min(MAX_ORBIT, frame.orbit.yaw - dx * 0.004));
    frame.orbit.pitch = Math.max(-MAX_ORBIT, Math.min(MAX_ORBIT, frame.orbit.pitch + dy * 0.004));
  };

  const label = focused ? DATASET_LABEL[focused] : "";
  return (
    <FocusContext.Provider value={{ open }}>
      {children}
      {mounted
        ? createPortal(
            <AnimatePresence>
              {focused ? (
                <Scrim
                  key="scrim"
                  reduced={reduced}
                  onPointerDown={(e) => {
                    drag.current = { x: e.clientX, y: e.clientY, moved: false };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current;
                    if (!d) return;
                    const dx = e.clientX - d.x;
                    const dy = e.clientY - d.y;
                    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
                    nudge(dx, dy);
                    d.x = e.clientX;
                    d.y = e.clientY;
                  }}
                  onPointerUp={() => {
                    const d = drag.current;
                    drag.current = null;
                    if (d && !d.moved) exit();
                  }}
                  onWheel={(e) => nudge(e.deltaX * 0.5, e.deltaY * 0.5)}
                />
              ) : null}
              {focused ? (
                <Sheet key={`sheet-${focused}`} sheetRef={sheet} dataset={focused} reduced={reduced}>
                  <header className="flex items-center gap-2.5 border-b border-line px-5 py-4">
                    <PanelIcon dataset={focused} />
                    <h2 id={`focus-sheet-${focused}`} className="text-[15px] font-medium text-ink">
                      Focused: {label}
                    </h2>
                    <button
                      ref={close}
                      type="button"
                      onClick={() => exit()}
                      aria-label={`Close ${label} focus`}
                      className="ml-auto grid size-9 place-items-center rounded-sm text-ink-dim transition-colors hover:bg-amber-soft hover:text-ink pointer-coarse:size-11"
                    >
                      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </header>
                  {/* Scrollable region: focusable so keyboard users can scroll it. */}
                  <div tabIndex={0} role="region" aria-label={`${label} detail`} className="min-h-0 flex-1 overflow-y-auto p-5">
                    {details[focused]}
                  </div>
                  <p className="hud-label border-t border-line px-5 py-2.5">Esc or Back to leave · drag to look around</p>
                </Sheet>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </FocusContext.Provider>
  );
}

/** Adds ?focus=<key> as a new history entry (so Back leaves focus). */
function pushFocus(key: DatasetKey) {
  const url = new URL(window.location.href);
  if (url.searchParams.get("focus") === key) return;
  url.searchParams.set("focus", key);
  window.history.pushState(null, "", url);
}

/**
 * The docked sheet. While it animates out it is already gone for assistive tech and the pointer (inert,
 * aria-hidden), so nobody can act on a sheet that has been closed.
 */
function Sheet({ dataset, reduced, sheetRef, children }: { dataset: DatasetKey; reduced: boolean; sheetRef: React.Ref<HTMLElement>; children: ReactNode }) {
  const present = useIsPresent();
  return (
    <motion.aside
      ref={sheetRef}
      data-focus-layer
      layoutId={reduced ? undefined : `panel-${dataset}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`focus-sheet-${dataset}`}
      aria-hidden={present ? undefined : true}
      inert={!present}
      className="glass-raised fixed top-4 right-4 bottom-4 z-50 flex w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden"
      initial={reduced ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduced ? { duration: 0.16 } : SPRING}
    >
      {children}
    </motion.aside>
  );
}

/** The click-catcher over the scene. Once it starts fading out it lets the pointer through. */
function Scrim({ reduced, ...handlers }: { reduced: boolean } & Pick<
  React.ComponentProps<"div">,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onWheel"
>) {
  const present = useIsPresent();
  return (
    <motion.div
      data-focus-layer
      aria-hidden
      className={`fixed inset-0 z-40 cursor-grab active:cursor-grabbing ${present ? "" : "pointer-events-none"}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0.16 : 0.32 }}
      {...(present ? handlers : {})}
    />
  );
}
