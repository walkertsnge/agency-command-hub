"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { STATUS_GLYPH, type Status } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { AlertRow } from "@/lib/command-center";
import { resolveAlert, snoozeAlert } from "@/lib/command-center-actions";
import type { ActionResult } from "@/lib/clients/actions";
import { EnginePanel } from "./panel";

const STATUS: Record<AlertRow["severity"], { status: Status; word: string; tone: string }> = {
  critical: { status: "danger", word: "Critical", tone: "text-danger" },
  warn: { status: "warn", word: "Warning", tone: "text-warn" },
  info: { status: "info", word: "Note", tone: "text-ink-dim" },
};
const SNOOZE = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
];
const SHOWN = 6;

const small =
  "h-8 rounded-sm border border-glass-edge-hi px-2.5 text-[12px] text-ink-dim transition-colors duration-(--dur-hover) hover:border-amber/50 hover:bg-amber-soft hover:text-ink disabled:opacity-50 pointer-coarse:h-11";

/** One alert: what is wrong, a link to where it is fixed, snooze and resolve. */
export function AlertItem({ alert: a }: { alert: AlertRow }) {
  const [pending, start] = useTransition();
  const [gone, setGone] = useState(false);
  const toast = useToast();
  const s = STATUS[a.severity];
  // Hidden at once, so a click never seems to do nothing; it comes back when saving fails.
  const run = (action: () => Promise<ActionResult>, said: string) => {
    setGone(true);
    start(async () => {
      const res = await action().catch(() => ({ ok: false as const, error: "Could not save that. Are you signed in?" }));
      if (res.ok) return toast({ tone: "ok", title: said });
      setGone(false);
      toast({ tone: "danger", title: res.error });
    });
  };
  if (gone) return null;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5" data-severity={a.severity}>
      <span aria-hidden className={cn("w-3 shrink-0 text-[12px]", s.tone)}>
        {STATUS_GLYPH[s.status]}
      </span>
      <p className="min-w-[200px] flex-1 text-[14px] text-ink">
        <span className="sr-only">{s.word}: </span>
        {a.link ? (
          <Link href={a.link} className="rounded-xs hover:underline" {...(a.link.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
            {a.message}
          </Link>
        ) : (
          a.message
        )}
      </p>
      <div className="ml-auto flex shrink-0 gap-1.5">
        <select
          aria-label={`Snooze: ${a.message}`}
          disabled={pending}
          value=""
          onChange={(e) => {
            const days = Number(e.target.value);
            if (days) run(() => snoozeAlert(a.id, days), `Snoozed for ${SNOOZE.find((x) => x.days === days)?.label}`);
          }}
          className={cn(small, "bg-transparent")}
        >
          <option value="">Snooze</option>
          {SNOOZE.map((x) => (
            <option key={x.days} value={x.days}>
              {x.label}
            </option>
          ))}
        </select>
        <button type="button" disabled={pending} aria-label={`Resolve: ${a.message}`} onClick={() => run(() => resolveAlert(a.id), "Resolved")} className={small}>
          Resolve
        </button>
      </div>
    </li>
  );
}

/** Every open alert, most severe first (the query sorts them). */
export function AlertsPanel({ alerts, i = 0, anchor = true }: { alerts: AlertRow[]; i?: number; anchor?: boolean }) {
  const count = (sev: AlertRow["severity"]) => alerts.filter((a) => a.severity === sev).length;
  return (
    <EnginePanel
      dataset="alerts"
      anchorId={anchor ? "alerts" : undefined}
      title="Alerts"
      i={i}
      meta={alerts.length ? `${count("critical")} ${STATUS_GLYPH.danger} · ${count("warn")} ${STATUS_GLYPH.warn} · ${count("info")} ${STATUS_GLYPH.info}` : undefined}
    >
      {alerts.length ? (
        <>
          <ul aria-label="Open alerts, most severe first" className="-mt-2 grid gap-x-8 xl:grid-cols-2">
            {alerts.slice(0, SHOWN).map((a) => (
              <AlertItem key={a.id} alert={a} />
            ))}
          </ul>
          {alerts.length > SHOWN ? <p className="mt-3 text-[13px] text-ink-dim">{alerts.length - SHOWN} more: open Focus to see them all.</p> : null}
        </>
      ) : (
        <p className="text-[14px] text-ink-dim">
          <span aria-hidden className="text-ok">
            {STATUS_GLYPH.ok}{" "}
          </span>
          All clear. The rules run every ten minutes.
        </p>
      )}
    </EnginePanel>
  );
}
