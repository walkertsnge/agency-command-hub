"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { approvalLabel, fieldsText, type Field } from "@/lib/approvals";
import { downloadCsv, toCsv } from "@/lib/csv";

export type ApprovalRow = {
  id: string;
  type: string;
  client: { slug: string; name: string } | null;
  byAi: boolean;
  fields: Field[];
  /** A written diff stored with the row (Phase 2 messages and code changes). */
  diff: string | null;
  person: string;
  at: string;
  when: string;
  result: string | null;
};

const TONE: Record<string, Status> = { done: "ok", sent: "ok", merged: "ok", booked: "ok", pr_opened: "info", failed: "danger" };
const words = (s: string) => s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const options = (all: string, values: string[], label: (v: string) => string = (v) => v) => [
  { value: "", label: all },
  ...[...new Set(values)].map((v) => ({ value: v, label: label(v) })).sort((a, b) => a.label.localeCompare(b.label)),
];

export function ApprovalLog({ rows, limited }: { rows: ApprovalRow[]; limited: boolean }) {
  const [client, setClient] = useState("");
  const [type, setType] = useState("");
  const [person, setPerson] = useState("");
  const shown = rows.filter((r) => (!client || r.client?.name === client) && (!type || r.type === type) && (!person || r.person === person));

  function exportCsv() {
    const csv = toCsv([
      ["Approved at", "Action", "Client", "Proposed by", "Approved by", "Approved version", "Diff", "Result"],
      ...shown.map((r) => [r.at, approvalLabel(r.type), r.client?.name, r.byAi ? "AI" : "Person", r.person, fieldsText(r.fields), r.diff, r.result]),
    ]);
    downloadCsv(`approvals-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Client" value={client} onChange={(e) => setClient(e.target.value)} options={options("All clients", rows.flatMap((r) => (r.client ? [r.client.name] : [])))} className="w-52" />
        <Select label="Type" value={type} onChange={(e) => setType(e.target.value)} options={options("All types", rows.map((r) => r.type), approvalLabel)} className="w-52" />
        <Select label="Person" value={person} onChange={(e) => setPerson(e.target.value)} options={options("Everyone", rows.map((r) => r.person))} className="w-52" />
        <p className="tabular ml-auto text-[13px] text-ink-dim" aria-live="polite">
          {shown.length} of {rows.length}
        </p>
        <Button onClick={exportCsv} disabled={!shown.length}>
          Export CSV
        </Button>
      </div>
      <Table caption="Approval log, newest first">
        <THead>
          <tr>
            <Th>When</Th>
            <Th>Action</Th>
            <Th>Client</Th>
            <Th>Approved version</Th>
            <Th>Proposed by</Th>
            <Th>Approved by</Th>
            <Th>Result</Th>
          </tr>
        </THead>
        <TBody>
          {shown.length === 0 ? <TEmpty colSpan={7}>{rows.length ? "Nothing matches these filters." : "Nothing approved yet."}</TEmpty> : null}
          {shown.map((r) => (
            <Tr key={r.id} data-testid="approval" className="align-top">
              <Td className="tabular whitespace-nowrap text-ink-dim">
                <time dateTime={r.at}>{r.when}</time>
              </Td>
              <Td className="whitespace-nowrap">{approvalLabel(r.type)}</Td>
              <Td>
                {r.client ? (
                  <Link href={`/clients/${r.client.slug}`} className="rounded-xs text-ink hover:text-amber">
                    {r.client.name}
                  </Link>
                ) : (
                  "–"
                )}
              </Td>
              <Td className="min-w-[260px]">
                <dl className="flex flex-col gap-0.5 text-[13px]">
                  {r.fields.map((f) => (
                    <div key={f.key} className="flex gap-2">
                      <dt className="shrink-0 text-ink-dim">{f.name}</dt>
                      <dd className="whitespace-pre-line text-ink">
                        {f.before ? (
                          <>
                            <del className="text-ink-dim">{f.before}</del>{" "}
                          </>
                        ) : null}
                        {f.after == null ? "removed" : f.before ? <ins className="no-underline">{f.after}</ins> : f.after}
                      </dd>
                    </div>
                  ))}
                </dl>
                {r.diff ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[13px] text-ink-dim hover:text-ink">What was edited</summary>
                    <pre className="mt-1 max-h-60 overflow-auto text-[12px] whitespace-pre-wrap">{r.diff}</pre>
                  </details>
                ) : null}
              </Td>
              <Td>{r.byAi ? "AI" : "Person"}</Td>
              <Td className="whitespace-nowrap">{r.person}</Td>
              <Td>{r.result ? <StatusPill status={TONE[r.result] ?? "neutral"}>{words(r.result)}</StatusPill> : "–"}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <p className="mt-3 text-[13px] text-ink-dim">
        {limited ? "The newest 1,000 entries. " : ""}The database refuses any change or deletion here, also from the owner.
      </p>
    </>
  );
}
