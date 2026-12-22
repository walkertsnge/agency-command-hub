"use client";

import { EASE } from "@/lib/motion";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "ok" | "warn" | "danger";
type Toast = { id: number; tone: Tone; title: string; body?: string };
type ToastInput = Omit<Toast, "id"> & { durationMs?: number };

const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

export function useToast() {
  const push = useContext(ToastContext);
  if (!push) throw new Error("useToast must be used inside <ToastProvider>");
  return push;
}

const bar: Record<Tone, string> = {
  info: "bg-amber",
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Array<Toast & { durationMs: number }>>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback((t: ToastInput) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-3), { ...t, id, durationMs: t.durationMs ?? (t.tone === "danger" ? 9000 : 5000) }]);
  }, []);
  const value = useMemo(() => push, [push]);

  // Polite for routine news, assertive only for failures.
  const polite = toasts.filter((t) => t.tone !== "danger");
  const urgent = toasts.filter((t) => t.tone === "danger");

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
        <div role="status" aria-live="polite" className="flex flex-col gap-2">
          <ToastList toasts={polite} onDismiss={dismiss} />
        </div>
        <div role="alert" aria-live="assertive" className="flex flex-col gap-2">
          <ToastList toasts={urgent} onDismiss={dismiss} />
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastList({ toasts, onDismiss }: { toasts: Array<Toast & { durationMs: number }>; onDismiss: (id: number) => void }) {
  return (
    <AnimatePresence initial={false}>
      {toasts.map((t) => (
        <motion.div
          key={t.id}
          layout
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: EASE }}
          className="pointer-events-auto"
        >
          <ToastCard toast={t} onDismiss={() => onDismiss(t.id)} />
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast & { durationMs: number }; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(onDismiss, toast.durationMs);
    return () => clearTimeout(timer);
  }, [paused, onDismiss, toast.durationMs]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="glass-raised flex gap-4 overflow-hidden rounded-lg py-2 pr-4 pl-4"
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5", bar[toast.tone])} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">{toast.title}</p>
        {toast.body ? <p className="mt-0 text-[14px] text-ink-dim">{toast.body}</p> : null}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className="grid size-6 shrink-0 place-items-center rounded-xs text-ink-dim hover:bg-glass-solid hover:text-ink">
        <svg aria-hidden viewBox="0 0 10 10" className="size-2">
          <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
    </div>
  );
}
