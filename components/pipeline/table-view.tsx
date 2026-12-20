"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { PipelineCard } from "@/lib/clients/queries";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatEur } from "@/lib/format";
import { daysSince, isOverdue, STAGE_LABEL, STAGES, VERTICAL_LABEL, type Vertical } from "@/lib/pipeline";

const order = new Map(STAGES.map((s, i) => [s.id, i]));
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" }) : "");

export function PipelineTable({ cards }: { cards: PipelineCard[] }) {
  const rows = [...cards].sort((a, b) => (order.get(a.stage)! - order.get(b.stage)!) || a.business_name.localeCompare(b.business_name));

  function exportCsv() {
    const csv = toCsv([
      ["Business", "Stage", "Vertical", "Town", "Track", "Package", "Build (EUR)", "Monthly (EUR)", "Holder", "Days in stage", "Next action", "Next action due", "Phone", "WhatsApp"],
      ...rows.map((c) => [
        c.business_name,
        STAGE_LABEL[c.stage],
        VERTICAL_LABEL[c.vertical as Vertical] ?? c.vertical,
        c.town,
        c.track,
        c.package?.name,
        c.package ? c.package.build_cents / 100 : null,
        c.package ? c.package.monthly_cents / 100 : null,
        c.holder?.name,
        daysSince(c.stage_changed_at),
        c.next_action,
        c.next_action_due?.slice(0, 10),
        c.phone,
        c.whatsapp,
      ]),
    ]);
    downloadCsv(`pipeline-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="tabular text-[13px] text-ink-dim" aria-live="polite">
          {rows.length} {rows.length === 1 ? "client" : "clients"}
        </p>
        <Button size="sm" onClick={exportCsv} disabled={rows.length === 0}>
          Export CSV
        </Button>
      </div>
      <Table caption="Pipeline">
        <THead>
          <Tr>
            <Th>Business</Th>
            <Th>Stage</Th>
            <Th>Vertical</Th>
            <Th>Town</Th>
            <Th>Track</Th>
            <Th numeric>Package</Th>
            <Th>Holder</Th>
            <Th numeric>Days</Th>
            <Th>Next action</Th>
          </Tr>
        </THead>
        <TBody>
          {rows.length === 0 ? <TEmpty colSpan={9}>No clients match these filters.</TEmpty> : null}
          {rows.map((c) => (
            <Tr key={c.id} interactive>
              <Td>
                <Link href={`/clients/${c.slug}`} className="rounded-xs text-ink hover:text-amber">
                  {c.business_name}
                </Link>
              </Td>
              <Td className="whitespace-nowrap">{STAGE_LABEL[c.stage]}</Td>
              <Td className="text-ink-dim">{VERTICAL_LABEL[c.vertical as Vertical] ?? c.vertical}</Td>
              <Td className="text-ink-dim">{c.town}</Td>
              <Td className="tabular">{c.track}</Td>
              <Td numeric className="whitespace-nowrap">{c.package ? `${formatEur(c.package.build_cents)} + ${formatEur(c.package.monthly_cents)}` : "–"}</Td>
              <Td className="text-ink-dim">{c.holder?.name}</Td>
              <Td numeric>{daysSince(c.stage_changed_at)}</Td>
              <Td className={cn("text-[13px]", isOverdue(c.next_action_due) ? "text-danger" : "text-ink-dim")}>
                {c.next_action}
                {c.next_action_due ? <span className="tabular">{` · ${date(c.next_action_due)}`}</span> : null}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </>
  );
}
