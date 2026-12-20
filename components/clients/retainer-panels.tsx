"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select, Textarea } from "@/components/ui/field";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/clients/actions";
import { formatDate, formatInt } from "@/lib/format";
import { CHANNELS, whatsappLink, type Channel } from "@/lib/pipeline";
import { reportMonth, type ReportData } from "@/lib/reports";
import { logEditRequest, markReportSent, saveOwnerEnquiries, saveQuarterlyReview, saveReport, setEditDone, shareReport } from "@/lib/retainer-actions";

/** Runs an action, says what happened, and resolves to whether it worked. */
function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (action: () => Promise<ActionResult>, said: string, after?: () => void) =>
    start(async () => {
      const res = await action().catch(() => ({ ok: false as const, error: "Could not save. Are you signed in?" }));
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title: said });
      after?.();
    });
  return { pending, run };
}

// ---------------------------------------------------------------------------
// Edit requests
// ---------------------------------------------------------------------------
const localNow = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function LogEditButton({ clientId, channel }: { clientId: string; channel: Channel }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useRun();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const at = new Date(String(fd.get("receivedAt")));
    run(
      () =>
        logEditRequest({
          clientId,
          request: String(fd.get("request")),
          channel: String(fd.get("channel")) as Channel,
          receivedAt: Number.isNaN(at.getTime()) ? "" : at.toISOString(),
        }),
      "Request logged",
      () => setOpen(false),
    );
  }
  return (
    <>
      <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
        Log a request
      </Button>
      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Log an edit request" description="The 48 hours run from the moment they asked.">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Textarea label="What they asked for" name="request" rows={4} maxLength={2000} required />
            <Select label="Asked by" name="channel" defaultValue={channel} options={CHANNELS.map((c) => ({ value: c.id, label: c.label }))} />
            <Input label="When they asked" name="receivedAt" type="datetime-local" defaultValue={localNow()} required />
            <Button type="submit" variant="primary" loading={pending}>
              Log request
            </Button>
          </form>
        </Drawer>
      ) : null}
    </>
  );
}

export function EditDoneButton({ id, isDone }: { id: string; isDone: boolean }) {
  const { pending, run } = useRun();
  return (
    <Button size="sm" variant={isDone ? "ghost" : "secondary"} loading={pending} onClick={() => run(() => setEditDone(id, !isDone), isDone ? "Open again" : "Marked as done")}>
      {isDone ? "Reopen" : "Done"}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Monthly reports
// ---------------------------------------------------------------------------
export type ReportView = {
  id: string;
  month: string;
  dueOn: string | null;
  data: ReportData;
  workDone: string;
  suggestion: string;
  formEnquiries: number | null;
  ownerEnquiries: number | null;
  url: string | null;
  sentAt: string | null;
  late: boolean;
};

const optionalCount = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : /^\d{1,6}$/.test(s) ? Number(s) : NaN;
};

export function ReportList({ reports, business, whatsapp }: { reports: ReportView[]; business: string; whatsapp: string | null }) {
  const [editing, setEditing] = useState<string | null>(null);
  const open = reports.find((r) => r.id === editing);
  return (
    <>
      <ul className="flex flex-col divide-y divide-line">
        {reports.map((r) => {
          const status: { tone: Status; label: string } = r.sentAt
            ? { tone: "ok", label: "Sent" }
            : r.late
              ? { tone: "danger", label: "Late" }
              : r.url
                ? { tone: "info", label: "Link open" }
                : { tone: "warn", label: "To write" };
          return (
            <li key={r.id} data-testid="report" className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <p className="flex items-center gap-2.5 text-ink">
                  {reportMonth(r.month)} <StatusPill status={status.tone}>{status.label}</StatusPill>
                </p>
                <p className="tabular mt-0.5 text-[13px] text-ink-dim">
                  {r.sentAt ? `Sent on ${formatDate(r.sentAt)}` : r.dueOn ? `Due on ${formatDate(r.dueOn)}` : "No due date"}
                  {r.ownerEnquiries != null ? ` · the owner says ${formatInt(r.ownerEnquiries)} enquiries` : ""}
                </p>
              </div>
              <Button size="sm" variant={r.sentAt ? "secondary" : "primary"} onClick={() => setEditing(r.id)}>
                {r.sentAt ? "Open" : "Prepare"}
              </Button>
            </li>
          );
        })}
      </ul>
      {open ? <ReportDrawer key={open.id} r={open} business={business} whatsapp={whatsapp} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function ReportDrawer({ r, business, whatsapp, onClose }: { r: ReportView; business: string; whatsapp: string | null; onClose: () => void }) {
  const { pending, run } = useRun();
  const toast = useToast();
  const sent = !!r.sentAt;
  const message = r.url ? `Hi ${business}, here is your website report for ${reportMonth(r.month)}: ${r.url}` : "";

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const share = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "share";
    const formEnquiries = optionalCount(fd.get("formEnquiries"));
    if (Number.isNaN(formEnquiries)) return toast({ tone: "danger", title: "Form enquiries needs a whole number" });
    run(
      async () => {
        const saved = await saveReport(r.id, { workDone: String(fd.get("workDone")), suggestion: String(fd.get("suggestion")), formEnquiries });
        return saved.ok && share ? shareReport(r.id) : saved;
      },
      share ? "Saved, and the link is open" : "Report saved",
    );
  }

  return (
    <Drawer open onClose={onClose} title={`Report for ${reportMonth(r.month)}`} description={sent ? "Sent reports cannot change." : "Nothing goes to the client until you pass the link on."} width="min(560px, 100vw)">
      <div className="flex flex-col gap-6">
        <dl className="grid grid-cols-2 gap-3 text-[14px]">
          <Fact k="Visitors" v={r.data.visits == null ? "No data yet" : formatInt(r.data.visits)} source="Cloudflare Web Analytics" />
          <Fact k="Uptime" v={r.data.uptime_pct == null ? "No data yet" : `${r.data.uptime_pct}%`} source="UptimeRobot, 30 days" />
        </dl>
        {sent ? (
          <div className="flex flex-col gap-4 text-[14px] whitespace-pre-line">
            <div>
              <h3 className="label mb-1">What we did this month</h3>
              <p>{r.workDone || "Nothing written."}</p>
            </div>
            <div>
              <h3 className="label mb-1">What we suggest next</h3>
              <p>{r.suggestion}</p>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Textarea label="What we did this month" name="workDone" rows={5} maxLength={4000} defaultValue={r.workDone} hint="Filled in from the finished edit requests. One per line." />
            <Textarea label="What we suggest next" name="suggestion" rows={4} maxLength={4000} defaultValue={r.suggestion} hint="One concrete idea." />
            <Input label="Enquiries through the form" name="formEnquiries" inputMode="numeric" autoComplete="off" defaultValue={r.formEnquiries ?? ""} hint="Leave empty if you do not know: the report then leaves it out." />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" value="save" loading={pending}>
                Save
              </Button>
              {r.url ? null : (
                <Button type="submit" value="share" variant="primary" loading={pending}>
                  Save and open the link
                </Button>
              )}
            </div>
          </form>
        )}
        {r.url ? (
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            <label className="flex flex-col gap-1.5">
              <span className="label">Link for the client</span>
              <input readOnly value={r.url} onFocus={(e) => e.currentTarget.select()} data-testid="report-url" className="tabular h-10 rounded-xs border border-line-hi bg-bg px-3 text-[13px] text-ink" />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  const ok = await navigator.clipboard.writeText(r.url!).then(() => true, () => false);
                  toast(ok ? { tone: "info", title: "Report link copied" } : { tone: "danger", title: "Could not copy. Select the link instead." });
                }}
              >
                Copy link
              </Button>
              <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-xs border border-glass-edge-hi px-3 text-[13px] text-ink hover:border-amber/50 pointer-coarse:h-11">
                See it, or save as PDF
              </a>
              {whatsapp && !sent ? (
                <a href={whatsappLink(whatsapp, message)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-xs border border-amber/60 bg-amber/10 px-3 text-[13px] text-amber hover:bg-amber/20 pointer-coarse:h-11">
                  Open WhatsApp
                </a>
              ) : null}
            </div>
            {sent ? null : (
              <div>
                <Button variant="primary" loading={pending} onClick={() => run(() => markReportSent(r.id), "Marked as sent")}>
                  I sent it
                </Button>
                <p className="mt-2 text-[12px] text-ink-dim">After you sent the message. The report is then locked and logged.</p>
              </div>
            )}
          </div>
        ) : null}
        <form
          className="flex items-end gap-2 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            const n = optionalCount(new FormData(e.currentTarget).get("owner"));
            run(() => saveOwnerEnquiries(r.id, n), "Saved");
          }}
        >
          <Input label="Enquiries the owner says they got" name="owner" inputMode="numeric" autoComplete="off" defaultValue={r.ownerEnquiries ?? ""} hint="Ask them. Only you see this." className="flex-1" />
          <Button type="submit" loading={pending} className="mb-[22px]">
            Save
          </Button>
        </form>
      </div>
    </Drawer>
  );
}

function Fact({ k, v, source }: { k: string; v: string; source: string }) {
  return (
    <div title={`Source: ${source}`}>
      <dt className="label">{k}</dt>
      <dd className="tabular mt-0.5 text-ink">{v}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quarterly review
// ---------------------------------------------------------------------------
export function QuarterlyReview({ review: r }: { review: { id: string; tier: boolean; referrals: boolean; domain: boolean; notes: string } }) {
  const [v, setV] = useState(r);
  const { pending, run } = useRun();
  const save = (finish: boolean) => run(() => saveQuarterlyReview(r.id, { tier: v.tier, referrals: v.referrals, domain: v.domain, notes: v.notes, finish }), finish ? "Review finished" : "Review saved");
  const checks = [
    { key: "tier", label: "Is this still the right package for them?" },
    { key: "referrals", label: "Asked for a referral" },
    { key: "domain", label: "Domain, SSL and renewals checked" },
  ] as const;
  return (
    <div className="flex flex-col gap-3">
      {checks.map((c) => (
        <label key={c.key} className="flex min-h-9 cursor-pointer items-center gap-3 text-[14px] text-ink pointer-coarse:min-h-11">
          <input type="checkbox" checked={v[c.key]} onChange={(e) => setV({ ...v, [c.key]: e.target.checked })} className="size-4 accent-[var(--amber)]" />
          {c.label}
        </label>
      ))}
      <Textarea label="Notes" rows={3} maxLength={2000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      <div className="flex gap-2">
        <Button size="sm" loading={pending} onClick={() => save(false)}>
          Save
        </Button>
        <Button size="sm" variant="primary" loading={pending} disabled={!(v.tier && v.referrals && v.domain)} onClick={() => save(true)}>
          Finish review
        </Button>
      </div>
    </div>
  );
}
