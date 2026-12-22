"use client";

import { ease } from "@/lib/motion";
import { useEffect, useState } from "react";
import { useBoot } from "@/components/shell/boot-context";
import { formatEur, formatInt } from "@/lib/format";

export type CountFormat = "eur" | "int";
// Looked up here, not passed in: functions cannot cross the server/client boundary.
const formatters: Record<CountFormat, (n: number) => string> = { eur: formatEur, int: formatInt };

/**
 * Renders `format(value)`. During the boot sequence the number counts up from zero;
 * otherwise (and under reduced motion) it renders the final value immediately.
 * Screen readers always get the final value.
 */
export function CountUp({ value, format, delayMs = 450, durationMs = 650 }: { value: number; format: CountFormat; delayMs?: number; durationMs?: number }) {
  const { playing } = useBoot();
  const fmt = formatters[format];
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (!playing || value === 0) return;
    let raf = 0;
    const start = performance.now() + delayMs;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / durationMs));
      const eased = ease(t);
      setShown(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, value, delayMs, durationMs]);

  return (
    <>
      <span aria-hidden>{fmt(shown)}</span>
      <span className="sr-only">{fmt(value)}</span>
    </>
  );
}
