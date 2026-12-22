"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/clients/actions";
import { parseEuros } from "@/lib/format";
import { METRICS, type MetricKey } from "@/lib/goals";
import { saveNotifications, savePlan, saveTargets } from "@/lib/goals-actions";
import type { Checkpoint } from "./plan-tracker";

const whole = (v: FormDataEntryValue | null) => (/^\d{1,6}$/.test(String(v ?? "").trim()) ? Number(v) : NaN);
const euros = (cents: number | null) => (cents == null ? "" : String(cents / 100));

/** Saves with a toast and keeps the first problem under the form. */
function useSave() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const save = (action: () => Promise<ActionResult>, said: string) => {
    setError(null);
    start(async () => {
      const res = await action().catch(() => ({ ok: false as const, error: "Could not save. Are you signed in?" }));
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: said });
    });
  };
  return { pending, error, setError, save };
}

const ErrorLine = ({ children }: { children: string | null }) =>
  children ? (
    <p role="alert" className="text-[14px] text-danger">
      {children}
    </p>
  ) : null;

export function PlanForm({ startDate, checkpoints }: { startDate: string | null; checkpoints: Checkpoint[] }) {
  const { pending, error, setError, save } = useSave();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const rows = checkpoints.map((c) => ({
      day: c.day,
      clients: whole(fd.get(`clients-${c.day}`)),
      collectedCents: parseEuros(String(fd.get(`collected-${c.day}`) ?? "")) ?? NaN,
      mrrCents: parseEuros(String(fd.get(`mrr-${c.day}`) ?? "")) ?? NaN,
    }));
    if (rows.some((r) => Object.values(r).some(Number.isNaN))) return setError("Every checkpoint needs a number, 0 or more.");
    save(() => savePlan({ startDate: String(fd.get("startDate")) || null, checkpoints: rows }), "Plan saved");
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <Input label="Day 1" name="startDate" type="date" defaultValue={startDate ?? ""} hint="The day count, the phases and the gates all run from this date." className="max-w-xs" />
      {checkpoints.length ? (
        <div>
          <h3 className="mb-2 text-[16px] text-ink">Suggested checkpoints</h3>
          <Table caption="Suggested checkpoints">
            <THead>
              <tr>
                <Th>Day</Th>
                <Th>Clients signed</Th>
                <Th>Collected, €</Th>
                <Th>MRR, €</Th>
              </tr>
            </THead>
            <TBody>
              {checkpoints.map((c) => (
                <Tr key={c.day}>
                  <Td className="tabular">{c.day}</Td>
                  {[
                    { name: `clients-${c.day}`, label: "Clients signed", value: String(c.clients ?? 0) },
                    { name: `collected-${c.day}`, label: "Collected, €", value: euros(c.collectedCents ?? 0) },
                    { name: `mrr-${c.day}`, label: "MRR, €", value: euros(c.mrrCents ?? 0) },
                  ].map((f) => (
                    <Td key={f.name}>
                      <input
                        name={f.name}
                        defaultValue={f.value}
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`${f.label} by day ${c.day}`}
                        className="tabular h-9 w-28 rounded-xs border border-line-hi bg-bg-deep/40 px-2 text-ink focus:border-amber focus:outline-none pointer-coarse:h-11"
                      />
                    </Td>
                  ))}
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" variant="primary" loading={pending} className="self-start">
        Save plan
      </Button>
    </form>
  );
}

export function TargetsForm({ weekly, daily }: { weekly: Record<MetricKey, number>; daily: string[] }) {
  const { pending, error, setError, save } = useSave();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const next = Object.fromEntries(METRICS.map((m) => [m.key, whole(fd.get(m.key))])) as Record<MetricKey, number>;
    if (Object.values(next).some(Number.isNaN)) return setError("Every target needs a whole number.");
    const lines = String(fd.get("daily") ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    save(() => saveTargets({ weekly: next, daily: lines }), "Targets saved");
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {METRICS.map((m) => (
          <Input key={m.key} label={m.label} name={m.key} inputMode="numeric" autoComplete="off" defaultValue={String(weekly[m.key])} />
        ))}
      </div>
      <p className="-mt-2 text-[14px] text-ink-dim">For the two of you together, each week. This week is shared out again when you save.</p>
      <Textarea label="Daily goals, one per line" name="daily" rows={5} defaultValue={daily.join("\n")} hint="Each of you starts the day with these. Changes show from tomorrow." />
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" variant="primary" loading={pending} className="self-start">
        Save targets
      </Button>
    </form>
  );
}

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-4 text-[14px] text-ink pointer-coarse:min-h-11">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-[var(--amber)]" />
      {label}
    </label>
  );
}

/** `team` and `reportDay` are null for the partner: only the owner changes them. */
export function NotificationsForm({ mine, team, reportDay }: { mine: boolean; team: boolean | null; reportDay: number | null }) {
  const { pending, error, setError, save } = useSave();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const day = reportDay == null ? undefined : whole(fd.get("reportDay"));
    if (Number.isNaN(day)) return setError("Choose a day from 1 to 28.");
    save(() => saveNotifications({ mine: fd.has("mine"), team: team == null ? undefined : fd.has("team"), reportDay: day }), "Saved");
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Check name="mine" label="Email me the morning digest" checked={mine} />
      {team != null ? <Check name="team" label="Send the morning digest at all (both of you)" checked={team} /> : null}
      {reportDay != null ? (
        <Input label="Monthly reports are due on day" name="reportDay" inputMode="numeric" defaultValue={String(reportDay)} hint="Of the next month. Applies to reports created from now on." className="max-w-xs" />
      ) : null}
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" variant="primary" loading={pending} className="self-start">
        Save
      </Button>
    </form>
  );
}
