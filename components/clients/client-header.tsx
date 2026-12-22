"use client";

import { useState } from "react";
import { MoveStageDrawer, type PackageOption } from "@/components/clients/move-stage-drawer";
import { stageTone } from "@/components/clients/directory";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/cn";
import type { ClientRow } from "@/lib/clients/queries";
import { formatEur } from "@/lib/format";
import { isOverdue, MANDATE_LABEL, STAGE_LABEL, VERTICAL_LABEL, whatsappLink, type MandateStatus, type Vertical } from "@/lib/pipeline";
import { DeleteClientButton } from "./delete-client-button";
import { IntakeLinkButton } from "./intake-link-button";

const quick = "inline-flex h-8 items-center rounded-xs border border-line-hi px-3 text-[13px] text-ink-dim hover:border-ink-dim hover:text-ink";

function Fact({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="mt-0.5 truncate text-[14px] text-ink" data-testid={testId}>
        {children}
      </dd>
    </div>
  );
}

export type BuildSummary = { pct: number | null; liveUrl: string | null; repoUrl: string | null };

export function ClientHeader({ client, holder, packages, build, mrrCents, canDelete }: { client: ClientRow; holder: string | null; packages: PackageOption[]; build: BuildSummary; mrrCents: number | null; canDelete: boolean }) {
  const [moving, setMoving] = useState(false);
  const pkg = client.packages;

  return (
    <header className="mb-6 border-b border-line pb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label mb-2">
            {VERTICAL_LABEL[client.vertical as Vertical] ?? client.vertical}
            {client.town ? ` · ${client.town}` : ""} · Track {client.track}
          </p>
          <h1 className="text-[32px] leading-tight text-ink">{client.business_name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={() => setMoving(true)}>
            Move stage
          </Button>
          <IntakeLinkButton clientId={client.id} />
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 xl:grid-cols-7">
        <Fact label="Stage" testId="client-stage">
          <StatusPill status={stageTone(client.stage)}>{STAGE_LABEL[client.stage]}</StatusPill>
        </Fact>
        <Fact label="Package">{pkg ? `${pkg.name} · ${formatEur(pkg.build_cents)}` : <span className="text-ink-dim">None yet</span>}</Fact>
        <Fact label="MRR">
          <span className="tabular">{mrrCents != null ? formatEur(mrrCents) : <span className="text-ink-dim">–</span>}</span>
        </Fact>
        <Fact label="Build" testId="client-build">
          {build.pct != null ? (
            <a href={`/clients/${client.slug}/build`} className="tabular hover:text-signal">{`${build.pct}%`}</a>
          ) : (
            <span className="text-ink-dim">No site yet</span>
          )}
        </Fact>
        <Fact label="Holder">{holder ?? <span className="text-ink-dim">Unassigned</span>}</Fact>
        <Fact label="SEPA mandate">
          <span className={cn(client.mandate_status === "active" ? "text-ok" : NEEDS_MANDATE.includes(client.stage) ? "text-warn" : "text-ink-dim")}>
            {MANDATE_LABEL[client.mandate_status as MandateStatus]}
          </span>
        </Fact>
        <Fact label="Next action">
          {client.next_action ? (
            <span className={cn(isOverdue(client.next_action_due) && "text-danger")}>
              {client.next_action}
              {client.next_action_due ? <span className="tabular text-[12px]">{` · ${new Date(client.next_action_due).toLocaleDateString("en-IE", { day: "numeric", month: "short", timeZone: "Europe/Madrid" })}`}</span> : null}
            </span>
          ) : (
            <span className="text-ink-dim">None</span>
          )}
        </Fact>
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        {client.phone ? (
          <a href={`tel:${client.phone}`} className={quick}>
            Call
          </a>
        ) : null}
        {client.whatsapp ? (
          <a href={whatsappLink(client.whatsapp)} target="_blank" rel="noreferrer" className={quick}>
            WhatsApp
          </a>
        ) : null}
        {client.email ? (
          <a href={`mailto:${client.email}`} className={quick}>
            Email
          </a>
        ) : null}
        {build.liveUrl ? (
          <a href={build.liveUrl} target="_blank" rel="noreferrer" className={quick}>
            Open live site
          </a>
        ) : null}
        {build.repoUrl ? (
          <a href={build.repoUrl} target="_blank" rel="noreferrer" className={quick}>
            Open repo
          </a>
        ) : null}
        {client.website ? (
          <a href={client.website} target="_blank" rel="noreferrer" className={quick}>
            Current website
          </a>
        ) : null}
        {canDelete ? <DeleteClientButton clientId={client.id} name={client.business_name} /> : null}
      </div>

      <MoveStageDrawer client={moving ? { ...client, package_id: client.package_id } : null} packages={packages} onClose={() => setMoving(false)} />
    </header>
  );
}

const NEEDS_MANDATE = ["won", "building", "live"];
