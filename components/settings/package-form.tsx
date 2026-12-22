"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { parseEuros } from "@/lib/format";
import { savePackage } from "@/lib/settings-actions";

export type PackageRow = { id: string; name: string; build_cents: number; monthly_cents: number; min_term_months: number; active: boolean };

const euros = (cents: number) => String(cents / 100);
const cell = "h-9 w-full rounded-xs border border-line-hi bg-bg-deep/40 px-2 text-ink tabular focus:border-amber focus:outline-none";

/** One package per row, saved on its own, so a typo in one price never touches the others. */
export function PackageForm({ pkg }: { pkg: PackageRow }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const buildCents = parseEuros(String(fd.get("build") ?? ""));
    const monthlyCents = parseEuros(String(fd.get("monthly") ?? ""));
    const minTermMonths = Number(String(fd.get("term") ?? "").trim() || "0");
    if (buildCents == null || monthlyCents == null) return setError("Prices are euros, for example 1490 or 39.50.");
    if (!Number.isInteger(minTermMonths)) return setError("Minimum term is whole months.");
    setError(null);
    start(async () => {
      const res = await savePackage({ id: pkg.id, name: String(fd.get("name") ?? ""), buildCents, monthlyCents, minTermMonths, active: fd.get("active") === "on" }).catch(() => ({ ok: false as const, error: "Could not save. Are you signed in?" }));
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: `${String(fd.get("name"))} saved` });
    });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 items-end gap-4 border-b border-line py-4 last:border-b-0 sm:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto_auto]" aria-label={`${pkg.name} package`}>
      <label className="col-span-2 flex flex-col gap-2 sm:col-span-1">
        <span className="label">Name</span>
        <input name="name" defaultValue={pkg.name} maxLength={40} required className={cell} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="label">Build, €</span>
        <input name="build" inputMode="decimal" defaultValue={euros(pkg.build_cents)} className={cell} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="label">Monthly, €</span>
        <input name="monthly" inputMode="decimal" defaultValue={euros(pkg.monthly_cents)} className={cell} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="label">Min. months</span>
        <input name="term" inputMode="numeric" defaultValue={String(pkg.min_term_months)} className={cell} />
      </label>
      <label className="flex h-9 items-center gap-2 text-[14px] text-ink-dim">
        <input type="checkbox" name="active" defaultChecked={pkg.active} className="size-4 accent-amber" />
        Offered
      </label>
      <Button type="submit" size="sm" loading={pending} className="h-9">Save</Button>
      {error ? <p role="alert" className="col-span-full text-[14px] text-danger">{error}</p> : null}
    </form>
  );
}
