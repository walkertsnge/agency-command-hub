"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PriceSummary } from "@/components/proposal/price-summary";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { parseEuros } from "@/lib/format";
import { saveProposal } from "@/lib/money-actions";
import { dateInDays } from "@/lib/pipeline";
import { packageDraft, totals, type LineItem, type PackageLike } from "@/lib/proposals/schema";

export type ProposalDraft = { id?: string; packageId: string; items: LineItem[]; scope: string[]; minTermMonths: number; retainerStartsOn: string | null };
type Row = { key: number; label: string; type: LineItem["type"]; amount: string };

const toRows = (items: LineItem[]): Row[] => items.map((i, key) => ({ key, label: i.label, type: i.type, amount: (i.cents / 100).toFixed(i.cents % 100 ? 2 : 0) }));

/** Pick a package, adjust the lines, save a draft. Nothing reaches the client from here. */
export function ProposalDrawer({ clientId, packages, initial, onClose }: { clientId: string; packages: PackageLike[]; initial: ProposalDraft | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const first = packages.find((p) => p.key === "core") ?? packages[0];
  const [packageId, setPackageId] = useState(initial?.packageId ?? first?.id ?? "");
  const blank = first ? packageDraft(first) : { items: [], scope: [], minTermMonths: 0 };
  const [rows, setRows] = useState<Row[]>(() => toRows(initial?.items ?? blank.items));
  const [scope, setScope] = useState((initial?.scope ?? blank.scope).join("\n"));
  const [term, setTerm] = useState(String(initial?.minTermMonths ?? blank.minTermMonths));
  const [startsOn, setStartsOn] = useState(initial ? (initial.retainerStartsOn ?? "") : dateInDays(14));

  function choose(id: string) {
    setPackageId(id);
    const pkg = packages.find((p) => p.id === id);
    if (!pkg) return;
    const d = packageDraft(pkg);
    setRows(toRows(d.items));
    setScope(d.scope.join("\n"));
    setTerm(String(d.minTermMonths));
  }
  const patch = (key: number, change: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const add = (row: Omit<Row, "key">) => setRows((list) => [...list, { ...row, key: Math.max(-1, ...list.map((r) => r.key)) + 1 }]);

  const items = rows.map((r) => ({ label: r.label.trim(), type: r.type, cents: parseEuros(r.amount) }));
  const valid = items.filter((i): i is LineItem => i.cents != null);
  const sum = totals(valid);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (valid.length !== items.length) return setError("Check the amounts: use numbers like 1490 or 1490.50.");
    start(async () => {
      const res = await saveProposal(
        { clientId, packageId, items: valid, scope: scope.split("\n").map((s) => s.trim()).filter(Boolean), minTermMonths: Number(term) || 0, retainerStartsOn: startsOn || null },
        initial?.id,
      );
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: "Draft saved", body: "Check it, then open the link for the client." });
      onClose();
      router.refresh();
    });
  }

  return (
    <Drawer open onClose={onClose} title={initial?.id ? "Edit proposal" : "New proposal"} description="Prices are ex-IVA. The client sees IVA and the total." width="min(620px, 100vw)">
      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <Select label="Package" value={packageId} onChange={(e) => choose(e.target.value)} placeholder="Choose a package" options={packages.map((p) => ({ value: p.id, label: p.name }))} hint="Changing the package resets the lines below." />

        <fieldset className="flex flex-col gap-4">
          <legend className="label mb-2">Lines</legend>
          {rows.map((r, n) => (
            <div key={r.key} className="grid grid-cols-2 gap-2 border-b border-line pb-4 sm:grid-cols-[1fr_120px_110px_auto] sm:items-start sm:border-0 sm:pb-0">
              <Input label={`Description ${n + 1}`} value={r.label} maxLength={120} onChange={(e) => patch(r.key, { label: e.target.value })} className="col-span-2 sm:col-span-1" />
              <Select
                label={`Charged ${n + 1}`}
                value={r.type}
                onChange={(e) => patch(r.key, { type: e.target.value as LineItem["type"] })}
                options={[
                  { value: "build", label: "Once" },
                  { value: "monthly", label: "Monthly" },
                ]}
              />
              <Input label={`Price ${n + 1}, €`} inputMode="decimal" value={r.amount} onChange={(e) => patch(r.key, { amount: e.target.value })} error={r.amount && r.amount !== "-" && parseEuros(r.amount) == null ? "Not a number" : undefined} />
              <Button size="sm" variant="ghost" className="justify-self-start sm:mt-6 sm:h-10" onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))} aria-label={`Remove line ${n + 1}`}>
                Remove
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => add({ label: "", type: "build", amount: "" })}>
              Add line
            </Button>
            <Button size="sm" variant="ghost" onClick={() => add({ label: "Discount", type: "build", amount: "-" })}>
              Add discount
            </Button>
          </div>
        </fieldset>

        <Textarea label="What is included" value={scope} rows={7} onChange={(e) => setScope(e.target.value)} hint="One point per line." />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Planned launch" type="date" value={startsOn} min={dateInDays(1)} onChange={(e) => setStartsOn(e.target.value)} hint="The retainer is first charged on this day." />
          <Input label="Minimum term, months" type="number" min={0} max={60} value={term} onChange={(e) => setTerm(e.target.value)} hint="0 means none." />
        </div>

        <div className="grid gap-6 rounded-lg border border-line p-4 sm:grid-cols-2" aria-live="polite" data-testid="proposal-preview">
          <PriceSummary title="Build" items={[]} netCents={sum.buildCents} />
          <PriceSummary title="Monthly" items={[]} netCents={sum.monthlyCents} suffix=" / month" />
        </div>

        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            Save draft
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
