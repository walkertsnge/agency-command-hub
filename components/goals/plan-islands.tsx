"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { extendPlanPhase, setGateValue } from "@/lib/goals-actions";

/** A gate criterion entered by hand: a tick when one is enough, otherwise a count. */
export function GateInput({ gateKey, label, target, value }: { gateKey: string; label: string; target: number; value: number }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  const toast = useToast();
  const save = (next: number) => {
    const before = v;
    setV(next);
    start(async () => {
      const res = await setGateValue(gateKey, next).catch(() => ({ ok: false as const, error: "Could not save that." }));
      if (!res.ok) {
        setV(before);
        toast({ tone: "danger", title: res.error });
      }
    });
  };
  if (target === 1)
    return (
      <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[13px] text-ink-dim pointer-coarse:min-h-11">
        <input type="checkbox" aria-label={`Done: ${label}`} checked={v >= 1} disabled={pending} onChange={(e) => save(e.target.checked ? 1 : 0)} className="size-4 accent-[var(--amber)]" />
        Done
      </label>
    );
  const step = "grid size-7 place-items-center rounded-xs border border-line-hi text-ink-dim hover:border-amber/50 hover:text-ink disabled:text-ink-faint pointer-coarse:size-11";
  return (
    <span className="flex shrink-0 items-center gap-2">
      <button type="button" aria-label={`One less: ${label}`} disabled={pending || v === 0} onClick={() => save(v - 1)} className={step}>
        −
      </button>
      <span className="tabular text-[13px] text-ink-dim" aria-live="polite">
        {v} / {target}
      </span>
      <button type="button" aria-label={`One more: ${label}`} disabled={pending} onClick={() => save(v + 1)} className={step}>
        +
      </button>
    </span>
  );
}

export function ExtendPhase({ phaseKey }: { phaseKey: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="text-ink-dim">Extend the phase?</span>
      {[7, 14].map((days) => (
        <Button
          key={days}
          size="sm"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await extendPlanPhase(phaseKey, days).catch(() => ({ ok: false as const, error: "Could not extend the phase." }));
              toast(res.ok ? { tone: "ok", title: `Phase extended by ${days} days`, body: "The later phases moved with it." } : { tone: "danger", title: res.error });
            })
          }
        >
          {days} days
        </Button>
      ))}
    </div>
  );
}
