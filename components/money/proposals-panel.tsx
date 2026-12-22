"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoveStageDrawer, type MoveTarget } from "@/components/clients/move-stage-drawer";
import { PriceSummary } from "@/components/proposal/price-summary";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatEur } from "@/lib/format";
import { withIva } from "@/lib/money";
import { closeProposal, issueProposal } from "@/lib/money-actions";
import { NEEDS_PACKAGE, whatsappLink } from "@/lib/pipeline";
import type { LineItem, PackageLike } from "@/lib/proposals/schema";
import { ProposalDrawer, type ProposalDraft } from "./proposal-drawer";

export type ProposalView = {
  id: string;
  status: "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired";
  url: string | null;
  packageId: string | null;
  packageName: string | null;
  items: LineItem[];
  scope: string[];
  buildCents: number;
  monthlyCents: number;
  minTermMonths: number;
  retainerStartsOn: string | null;
  createdAt: string;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  declinedAt: string | null;
  expiresAt: string | null;
};

const STATUS: Record<ProposalView["status"], { label: string; tone: Status }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "info" },
  viewed: { label: "Viewed", tone: "info" },
  accepted: { label: "Accepted", tone: "ok" },
  declined: { label: "Declined", tone: "danger" },
  expired: { label: "Closed", tone: "neutral" },
};

/** The last thing that happened to a proposal, in words. */
function history(p: ProposalView) {
  if (p.acceptedAt) return `Accepted by ${p.acceptedName} on ${formatDate(p.acceptedAt)}.`;
  if (p.declinedAt) return `Declined on ${formatDate(p.declinedAt)}.`;
  if (p.status === "expired") return "The client can no longer open this link.";
  if (p.viewedAt) return `First viewed on ${formatDate(p.viewedAt)}. Valid until ${formatDate(p.expiresAt!)}.`;
  if (p.sentAt) return `Link opened on ${formatDate(p.sentAt)}, not viewed yet. Valid until ${formatDate(p.expiresAt!)}.`;
  return `Created on ${formatDate(p.createdAt)}. The client cannot see it yet.`;
}

export function ProposalsPanel({ client, proposals, packages, whatsapp }: { client: MoveTarget; proposals: ProposalView[]; packages: PackageLike[]; whatsapp: string | null }) {
  const [editing, setEditing] = useState<ProposalDraft | "new" | null>(null);
  const [checking, setChecking] = useState<ProposalView | null>(null);
  const [confirming, setConfirming] = useState(false);
  const accepted = proposals.find((p) => p.status === "accepted");
  const needsWon = accepted && client.stage !== "lost" && !NEEDS_PACKAGE.includes(client.stage);

  return (
    <section aria-label="Proposals" className="panel p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-[20px]">Proposals</h2>
        <Button size="sm" variant={proposals.length ? "secondary" : "primary"} onClick={() => setEditing("new")}>
          New proposal
        </Button>
      </div>

      {needsWon ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ok/35 bg-ok/5 px-4 py-2" data-testid="confirm-won">
          <p className="text-[14px] text-ink">{accepted.acceptedName} accepted. Confirm to move the card to Won.</p>
          <Button size="sm" variant="primary" onClick={() => setConfirming(true)}>
            Confirm Won
          </Button>
        </div>
      ) : null}

      {proposals.length === 0 ? (
        <p className="text-[14px] text-ink-dim">No proposals yet. Start from a package and adjust it for this client.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {proposals.map((p) => (
            <li key={p.id} className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0" data-testid="proposal">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-ink">
                    {p.packageName ?? "Proposal"} <StatusPill status={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusPill>
                  </p>
                  <p className="mt-2 text-[14px] text-ink-dim">{history(p)}</p>
                </div>
                <p className="tabular text-[14px] text-gold">
                  {formatEur(p.buildCents)}
                  {p.monthlyCents ? ` + ${formatEur(p.monthlyCents)}/mo` : ""}
                  <span className="block text-[12px] text-ink-dim">{`${formatEur(withIva(p.buildCents).totalCents)}${p.monthlyCents ? ` + ${formatEur(withIva(p.monthlyCents).totalCents)}/mo` : ""} with IVA`}</span>
                </p>
              </div>
              <Actions
                p={p}
                business={client.business_name}
                whatsapp={whatsapp}
                onEdit={() => setEditing({ id: p.id, packageId: p.packageId ?? "", items: p.items, scope: p.scope, minTermMonths: p.minTermMonths, retainerStartsOn: p.retainerStartsOn })}
                onCheck={() => setChecking(p)}
              />
            </li>
          ))}
        </ul>
      )}

      {editing ? <ProposalDrawer clientId={client.id} packages={packages} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      {checking ? <IssueDrawer p={checking} business={client.business_name} onClose={() => setChecking(null)} /> : null}
      <MoveStageDrawer client={confirming ? client : null} to="won" packages={packages} onClose={() => setConfirming(false)} />
    </section>
  );
}

function Actions({ p, business, whatsapp, onEdit, onCheck }: { p: ProposalView; business: string; whatsapp: string | null; onEdit: () => void; onCheck: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();

  if (p.status === "draft") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={onCheck}>
          Review and open link
        </Button>
        <Button size="sm" onClick={onEdit}>
          Edit
        </Button>
      </div>
    );
  }
  if (!p.url || p.status === "declined" || p.status === "expired") return null;
  const url = p.url;
  const message = p.status === "accepted" ? `Hi ${business}, here is your proposal page with the payment steps: ${url}` : `Hi ${business}, here is the proposal for your new website: ${url}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={url}
        aria-label="Proposal link"
        data-testid="proposal-url"
        onFocus={(e) => e.currentTarget.select()}
        className="tabular h-8 min-w-0 flex-1 basis-60 rounded-xs border border-line-hi bg-bg-deep/40 px-2 text-[12px] text-ink-dim pointer-coarse:min-h-11"
      />
      <Button
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast({ tone: "info", title: "Proposal link copied" });
          } catch {
            toast({ tone: "warn", title: "Could not copy", body: "Select the link and copy it by hand." });
          }
        }}
      >
        Copy link
      </Button>
      {whatsapp ? (
        <a href={whatsappLink(whatsapp, message)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-xs border border-amber/60 bg-amber-soft px-4 text-[14px] text-amber hover:bg-amber/25 pointer-coarse:min-h-11">
          Write on WhatsApp
        </a>
      ) : null}
      {p.status !== "accepted" ? (
        <Button
          size="sm"
          variant="ghost"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await closeProposal(p.id);
              toast(res.ok ? { tone: "ok", title: "Link closed", body: "The client can no longer open it." } : { tone: "danger", title: res.error });
              router.refresh();
            })
          }
        >
          Close link
        </Button>
      ) : null}
    </div>
  );
}

/** Last look before the terms lock: exactly the prices the client will see. */
function IssueDrawer({ p, business, onClose }: { p: ProposalView; business: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <Drawer open onClose={onClose} title="Open the proposal link" description={`For ${business}. The terms lock and the link works for 14 days.`}>
      <div className="flex flex-col gap-6">
        {p.buildCents > 0 ? <PriceSummary title="Build" items={p.items.filter((i) => i.type === "build")} netCents={p.buildCents} /> : null}
        {p.monthlyCents > 0 ? <PriceSummary title="Monthly" items={p.items.filter((i) => i.type === "monthly")} netCents={p.monthlyCents} suffix=" / month" /> : null}
        <p className="text-[14px] text-ink-dim">
          {p.minTermMonths ? `Minimum term ${p.minTermMonths} months. ` : "No minimum term. "}
          {p.retainerStartsOn ? `First retainer charge on ${formatDate(p.retainerStartsOn)}. ` : "First retainer charge when the client signs. "}
          The card moves to Proposal sent. Nothing is sent for you: you copy the link or write on WhatsApp.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Not yet
          </Button>
          <Button
            variant="primary"
            loading={pending}
            onClick={() =>
              start(async () => {
                const res = await issueProposal(p.id);
                toast(res.ok ? { tone: "ok", title: "Proposal link is open", body: "Copy it or write on WhatsApp." } : { tone: "danger", title: res.error });
                onClose();
                router.refresh();
              })
            }
          >
            Open the link
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
