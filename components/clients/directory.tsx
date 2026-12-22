"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import type { IntakeStatus, PipelineCard } from "@/lib/clients/queries";
import { STAGE_LABEL, VERTICAL_LABEL, whatsappLink, type Stage, type Vertical } from "@/lib/pipeline";
import { IntakeCell } from "./intake-link-button";

export const stageTone = (s: Stage): Status => (s === "live" ? "ok" : s === "won" || s === "building" ? "info" : s === "lost" ? "danger" : s === "parked" ? "warn" : "neutral");

export function ClientDirectory({ clients, intakes }: { clients: PipelineCard[]; intakes: Record<string, IntakeStatus> }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(params.get("q") ?? "");
  const term = q.trim().toLowerCase();
  const rows = term
    ? clients.filter((c) => [c.business_name, c.town, c.phone, c.whatsapp].some((v) => v?.toLowerCase().includes(term)))
    : clients;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="label">Search</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              const next = new URLSearchParams(params);
              if (e.target.value) next.set("q", e.target.value);
              else next.delete("q");
              router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
            }}
            placeholder="Name, town or phone"
            className="h-10 w-72 max-w-full rounded-xs border border-line-hi bg-bg px-3 text-[15px] text-ink placeholder:text-ink-dim hover:border-ink-dim focus-visible:border-amber"
          />
        </label>
        <p className="tabular ml-auto text-[13px] text-ink-dim" aria-live="polite">
          {rows.length} of {clients.length}
        </p>
      </div>
      <Table caption="Clients and prospects">
        <THead>
          <Tr>
            <Th>Business</Th>
            <Th>Intake form</Th>
            <Th>Stage</Th>
            <Th>Vertical</Th>
            <Th>Town</Th>
            <Th>Holder</Th>
            <Th>Contact</Th>
          </Tr>
        </THead>
        <TBody>
          {rows.length === 0 ? <TEmpty colSpan={7}>{clients.length ? "No clients match." : "No clients yet."}</TEmpty> : null}
          {rows.map((c) => (
            <Tr key={c.id} interactive>
              <Td>
                <Link href={`/clients/${c.slug}`} className="rounded-xs font-medium text-ink hover:text-amber">
                  {c.business_name}
                </Link>
              </Td>
              <Td>
                <IntakeCell clientId={c.id} slug={c.slug} business={c.business_name} intake={intakes[c.id]} />
              </Td>
              <Td>
                <StatusPill status={stageTone(c.stage)}>{STAGE_LABEL[c.stage]}</StatusPill>
              </Td>
              <Td className="text-ink-dim">{VERTICAL_LABEL[c.vertical as Vertical] ?? c.vertical}</Td>
              <Td className="text-ink-dim">{c.town}</Td>
              <Td className="text-ink-dim">{c.holder?.name}</Td>
              <Td className="whitespace-nowrap text-[13px]">
                {c.whatsapp ? (
                  <a href={whatsappLink(c.whatsapp)} target="_blank" rel="noreferrer" className="rounded-xs text-ink-dim hover:text-amber">
                    WhatsApp
                  </a>
                ) : null}
                {c.whatsapp && c.phone ? <span className="text-ink-faint"> · </span> : null}
                {c.phone ? (
                  <a href={`tel:${c.phone}`} className="tabular rounded-xs text-ink-dim hover:text-amber">
                    {c.phone}
                  </a>
                ) : null}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </>
  );
}
