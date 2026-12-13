"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Select } from "@/components/ui/field";
import { STAGES, VERTICALS } from "@/lib/pipeline";
import { FILTER_KEYS, readFilters } from "./filters";

/** Filters live in the URL, so a filtered view can be bookmarked or shared between the two partners. */
export function FilterBar({ towns, members, children, showStage = true }: { towns: string[]; members: { id: string; name: string }[]; children?: ReactNode; showStage?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const f = readFilters(params);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  const active = FILTER_KEYS.some((k) => f[k]);

  return (
    <div className="mb-5 flex flex-wrap items-end gap-3" role="group" aria-label="Filters">
      {showStage ? (
        <Select label="Stage" className="w-40" value={f.stage ?? ""} onChange={(e) => set("stage", e.target.value)} options={[{ value: "", label: "All stages" }, ...STAGES.map((s) => ({ value: s.id, label: s.label }))]} />
      ) : null}
      <Select label="Vertical" className="w-48" value={f.vertical ?? ""} onChange={(e) => set("vertical", e.target.value)} options={[{ value: "", label: "All verticals" }, ...VERTICALS.map((v) => ({ value: v.id, label: v.label }))]} />
      <Select label="Town" className="w-40" value={f.town ?? ""} onChange={(e) => set("town", e.target.value)} options={[{ value: "", label: "All towns" }, ...towns.map((t) => ({ value: t, label: t }))]} />
      <Select label="Track" className="w-32" value={f.track ?? ""} onChange={(e) => set("track", e.target.value)} options={[{ value: "", label: "Both" }, { value: "A", label: "Track A" }, { value: "B", label: "Track B" }]} />
      <Select label="Holder" className="w-40" value={f.holder ?? ""} onChange={(e) => set("holder", e.target.value)} options={[{ value: "", label: "Both partners" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
      {active ? (
        <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="h-10 rounded-xs px-2 text-[13px] text-ink-dim hover:text-signal">
          Clear filters
        </button>
      ) : null}
      <div className="ml-auto flex items-end gap-2">{children}</div>
    </div>
  );
}
