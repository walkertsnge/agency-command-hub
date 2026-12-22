import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EditDoneButton, LogEditButton, QuarterlyReview, ReportList, type ReportView } from "@/components/clients/retainer-panels";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { getClient } from "@/lib/clients/queries";
import { formatDate, formatEur } from "@/lib/format";
import { MRR_STATUSES } from "@/lib/money-view";
import { requestOrigin } from "@/lib/origin";
import { CHANNELS } from "@/lib/pipeline";
import { madridDate } from "@/lib/plan";
import { readReportData, slaView } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

const DAY = 86_400_000;
const CHANNEL = Object.fromEntries(CHANNELS.map((c) => [c.id, c.label]));

function Panel({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="panel scroll-mt-20 p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={`${id}-title`} className="text-[20px]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function RetainerPage({ params }: PageProps<"/clients/[slug]/retainer">) {
  const { slug } = await params;
  const client = await getClient(slug);
  if (!client) notFound();
  const supabase = await createClient();
  const [editsQ, reportsQ, reviewsQ, subsQ, pkgQ, origin] = await Promise.all([
    supabase.from("edit_requests").select("id, request, channel, received_at, due_at, done_at").eq("client_id", client.id).order("received_at", { ascending: false }).limit(200),
    supabase.from("monthly_reports").select("*").eq("client_id", client.id).order("month", { ascending: false }),
    supabase.from("quarterly_reviews").select("*").eq("client_id", client.id).order("due_on", { ascending: false }),
    supabase.from("subscriptions").select("monthly_cents, status, started_at, min_term_end, canceled_at").eq("client_id", client.id).order("started_at", { ascending: false }),
    client.package_id ? supabase.from("packages").select("includes_retainer").eq("id", client.package_id).maybeSingle() : null,
    requestOrigin(),
  ]);
  if (editsQ.error || reportsQ.error || reviewsQ.error || subsQ.error) throw new Error("Could not load the retainer");

  const now = new Date().getTime();
  const included = pkgQ?.data?.includes_retainer ?? true;
  const open = editsQ.data.filter((e) => !e.done_at).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const finished = editsQ.data.filter((e) => e.done_at);
  const reports: ReportView[] = reportsQ.data.map((r) => ({
    id: r.id,
    month: r.month,
    dueOn: r.due_on,
    data: readReportData(r.data),
    workDone: r.work_done ?? "",
    suggestion: r.suggestion ?? "",
    formEnquiries: r.form_enquiries,
    ownerEnquiries: r.owner_reported_enquiries,
    url: r.shared_at ? `${origin}/report/${r.token}` : null,
    sentAt: r.sent_at,
    late: !r.sent_at && !!r.due_on && Date.parse(madridDate(now)) - Date.parse(r.due_on) >= 3 * DAY,
  }));
  const review = reviewsQ.data.find((r) => !r.done_at);
  const pastReviews = reviewsQ.data.filter((r) => r.done_at);
  const sub = subsQ.data.find((s) => MRR_STATUSES.includes(s.status)) ?? subsQ.data[0];

  const facts = [
    { k: "Package", v: client.packages?.name ?? "Not chosen", source: "client record" },
    { k: "Monthly", v: sub ? <span className="text-gold">{formatEur(sub.monthly_cents)}</span> : "No direct debit yet", source: "subscriptions" },
    { k: "Contract start", v: sub?.started_at ? formatDate(sub.started_at) : "No data yet", source: "subscriptions" },
    { k: "Minimum term until", v: sub?.min_term_end ? formatDate(sub.min_term_end) : sub ? "No minimum" : "No data yet", source: "subscriptions" },
    ...(sub?.canceled_at ? [{ k: "Ended", v: formatDate(sub.canceled_at), source: "subscriptions" }] : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <dl aria-label="Contract" className="panel flex flex-wrap gap-x-12 gap-y-4 p-6">
        {facts.map((f) => (
          <div key={f.k} title={`Source: ${f.source}`}>
            <dt className="label">{f.k}</dt>
            <dd className="tabular mt-2 text-ink">{f.v}</dd>
          </div>
        ))}
      </dl>

      {included ? null : (
        <p className="panel p-6 text-[14px] text-ink-dim" data-testid="no-retainer">
          {client.packages?.name} has no edits, monthly reports or quarterly reviews. If they ask for a change, quote it or offer Core.
        </p>
      )}

      {included || editsQ.data.length ? (
        <Panel id="edits" title="Edit requests" action={included ? <LogEditButton clientId={client.id} channel="whatsapp" /> : null}>
          {open.length ? (
            <ul aria-label="Open requests" className="flex flex-col divide-y divide-line">
              {open.map((e) => {
                const sla = slaView(e.due_at, now);
                return (
                  <li key={e.id} data-testid="edit-request" className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-[220px] flex-1">
                      <p className="whitespace-pre-line text-ink">{e.request}</p>
                      <p className="mt-0 text-[14px] text-ink-dim">
                        {CHANNEL[e.channel]}, {formatDate(e.received_at)}
                      </p>
                    </div>
                    <StatusPill status={sla.tone}>{sla.label}</StatusPill>
                    <EditDoneButton id={e.id} isDone={false} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[14px] text-ink-dim">{finished.length ? "Nothing open." : "No requests yet. Log each one as it arrives: the 48 hours start when they ask."}</p>
          )}
          {finished.length ? (
            <details className="mt-6 border-t border-line pt-4">
              <summary className="cursor-pointer text-[14px] text-ink-dim hover:text-ink">Done ({finished.length})</summary>
              <div className="mt-4">
                <Table caption="Finished requests">
                  <THead>
                    <tr>
                      <Th>Request</Th>
                      <Th>Asked</Th>
                      <Th>Done</Th>
                      <Th>In 48 h</Th>
                      <Th>
                        <span className="sr-only">Reopen</span>
                      </Th>
                    </tr>
                  </THead>
                  <TBody>
                    {finished.map((e) => (
                      <Tr key={e.id}>
                        <Td className="max-w-md whitespace-pre-line">{e.request}</Td>
                        <Td className="tabular whitespace-nowrap">{formatDate(e.received_at)}</Td>
                        <Td className="tabular whitespace-nowrap">{formatDate(e.done_at!)}</Td>
                        <Td>{e.done_at! <= e.due_at ? <StatusPill status="ok">Yes</StatusPill> : <StatusPill status="danger">No</StatusPill>}</Td>
                        <Td>
                          <EditDoneButton id={e.id} isDone />
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
            </details>
          ) : null}
        </Panel>
      ) : null}

      {included || reports.length ? (
        <Panel id="reports" title="Monthly reports">
          {reports.length ? (
            <ReportList reports={reports} business={client.business_name} whatsapp={client.whatsapp} />
          ) : (
            <p className="text-[14px] text-ink-dim">The first report appears on the 1st of the month after launch.</p>
          )}
        </Panel>
      ) : null}

      {included || reviewsQ.data.length ? (
        <Panel id="review" title="Quarterly review" action={review ? <span className="tabular text-[14px] text-ink-dim">Due on {formatDate(review.due_on)}</span> : null}>
          {review ? (
            <QuarterlyReview key={review.id} review={{ id: review.id, tier: review.tier_checked, referrals: review.referrals_asked, domain: review.domain_checked, notes: review.notes ?? "" }} />
          ) : (
            <p className="text-[14px] text-ink-dim">The first review is planned three months after launch.</p>
          )}
          {pastReviews.length ? (
            <ul className="mt-6 flex flex-col gap-4 border-t border-line pt-4 text-[14px]">
              {pastReviews.map((r) => (
                <li key={r.id}>
                  <span className="text-ink">Done on {formatDate(r.done_at!)}</span>
                  {r.notes ? <span className="block whitespace-pre-line text-ink-dim">{r.notes}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
