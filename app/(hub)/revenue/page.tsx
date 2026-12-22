import type { Metadata } from "next";
import Link from "next/link";
import { ColumnChart } from "@/components/money/column-chart";
import { PaymentsTable } from "@/components/money/payments";
import { ReserveTransferButton } from "@/components/money/reserve-transfer";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatFigure } from "@/components/ui/stat-figure";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { formatDate, formatEur } from "@/lib/format";
import { taxReserve } from "@/lib/money";
import { averageBuild, collectedByMonth, lifetimeValue, monthLabel, mrrByMonth, MRR_STATUSES, outstanding } from "@/lib/money-view";
import { madridDate } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Revenue" };

const RETAINER = { key: "retainer", label: "Retainer", color: "var(--chart-retainer)" };
const BUILD = { key: "build", label: "Build", color: "var(--chart-build)" };
const RECENT = 50;
// Two lead figures over three on a tablet; one row of five on a laptop.
const LEAD = "sm:col-span-3 xl:col-span-1";
const REST = "sm:col-span-2 xl:col-span-1";

type ClientRef = { slug: string; business_name: string } | null;
const ref = (c: ClientRef) => (c ? { slug: c.slug, name: c.business_name } : null);

export default async function RevenuePage() {
  const supabase = await createClient();
  const [paymentsQ, subsQ, proposalsQ, transfersQ, alertsQ, stripeQ] = await Promise.all([
    supabase.from("payments").select("id, client_id, proposal_id, kind, source, amount_cents, iva_cents, paid_at, factura_number, notes, clients(slug, business_name)").order("paid_at", { ascending: false }),
    supabase.from("subscriptions").select("id, monthly_cents, status, started_at, canceled_at, clients(slug, business_name)"),
    supabase.from("proposals").select("id, client_id, build_cents, accepted_at, clients(slug, business_name)").eq("status", "accepted").order("accepted_at", { ascending: false }),
    supabase.from("reserve_transfers").select("amount_cents"),
    supabase.from("alerts").select("id, severity, message, link, created_at").in("rule", ["payment_failed", "stripe_unlinked", "stripe_event_failed"]).is("resolved_at", null).order("created_at", { ascending: false }),
    supabase.from("integrations").select("config").eq("kind", "stripe").maybeSingle(), // owner only; empty for the partner
  ]);
  if (paymentsQ.error || subsQ.error || proposalsQ.error || transfersQ.error || alertsQ.error) throw new Error("Could not load revenue");

  const now = new Date().getTime();
  const payments = paymentsQ.data;
  const subs = subsQ.data;
  const active = subs.filter((s) => MRR_STATUSES.includes(s.status));
  const mrr = subs.length ? active.reduce((n, s) => n + s.monthly_cents, 0) : null;
  const mrrMonths = mrrByMonth(subs, now);
  const months = collectedByMonth(payments, now);
  const thisMonth = months.at(-1);
  const reserve = taxReserve(payments, transfersQ.data);

  // One accepted proposal per client counts: the latest. An earlier one was replaced.
  const seen = new Set<string>();
  const accepted = proposalsQ.data.filter((p) => !seen.has(p.client_id) && seen.add(p.client_id));
  const owed = accepted
    .map((p) => ({ ...p, ...outstanding(p.build_cents, payments.filter((x) => x.client_id === p.client_id && (!x.proposal_id || x.proposal_id === p.id))) }))
    .filter((p) => p.totalGross > 0);
  const churned = subs.filter((s) => s.status === "canceled").sort((a, b) => (b.canceled_at ?? "").localeCompare(a.canceled_at ?? ""));
  const testMode = (stripeQ.data?.config as { livemode?: boolean } | null)?.livemode === false;
  const empty = !payments.length && !subs.length && !accepted.length;

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Revenue"
        description="Stripe payments arrive on their own. Record transfers and cash on a client's Money tab. Figures are ex-IVA unless they say otherwise."
        actions={testMode ? <StatusPill status="warn">Stripe test mode</StatusPill> : undefined}
      />

      {alertsQ.data.length ? (
        <section aria-label="Needs attention" className="mb-8">
          <h2 className="mb-4 text-[20px]">Needs attention</h2>
          <ul className="glass divide-y divide-line px-4">
            {alertsQ.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-[14px]">
                <StatusPill status={a.severity === "critical" ? "danger" : "warn"}>{a.severity === "critical" ? "Failed" : "Check"}</StatusPill>
                <span className="min-w-0 flex-1 text-ink">{a.link && a.link !== "/revenue" ? <Link href={a.link} className="hover:text-amber">{a.message}</Link> : a.message}</span>
                <span className="tabular text-[14px] text-ink-dim">{formatDate(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mb-8 grid gap-4 sm:grid-cols-6 xl:grid-cols-5">
        <StatFigure className={LEAD} label="MRR" value={mrr} format="eur" size="md" source="active retainers in subscriptions" note={mrr == null ? "Starts with the first retainer" : `${active.length} active retainer${active.length === 1 ? "" : "s"}`} />
        <StatFigure className={LEAD} label="Total revenue" value={lifetimeValue(payments)} format="eur" size="md" source="all payments, ex-IVA, refunds taken off" note={payments.length ? `${payments.length} payment${payments.length === 1 ? "" : "s"} to date` : "Starts with the first payment"} />
        <StatFigure
          className={REST}
          label="Collected this month"
          value={thisMonth ? thisMonth.buildCents + thisMonth.retainerCents : null}
          format="eur"
          size="md"
          source={`payments dated ${monthLabel(madridDate(now).slice(0, 7), true)}`}
          note={thisMonth ? `${formatEur(thisMonth.buildCents)} build, ${formatEur(thisMonth.retainerCents)} retainer` : "Starts with the first payment"}
        />
        <StatFigure className={REST} label="Outstanding, with IVA" value={accepted.length ? owed.reduce((n, p) => n + p.totalGross, 0) : null} format="eur" size="md" source="accepted proposals minus deposits and balances paid" note={accepted.length ? `${owed.length} client${owed.length === 1 ? "" : "s"}` : "Starts with the first accepted proposal"} />
        <StatFigure className={REST} label="Average build fee" value={averageBuild(accepted.map((p) => p.build_cents))} format="eur" size="md" source="build price of accepted proposals" note={accepted.length ? `${accepted.length} accepted proposal${accepted.length === 1 ? "" : "s"}` : "Starts with the first accepted proposal"} />
      </div>

      {empty ? (
        <EmptyState title="No money yet">Send a proposal from a client&apos;s Money tab. Accepted proposals, payments and retainers show up here.</EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="MRR by month">
              {mrrMonths.length ? (
                <ColumnChart title="MRR at the end of each month" series={[{ ...RETAINER, label: "MRR" }]} points={mrrMonths.map((m) => ({ key: m.month, label: monthLabel(m.month), longLabel: monthLabel(m.month, true), values: [m.cents] }))} />
              ) : (
                <p className="text-ink-dim">No data yet</p>
              )}
            </Panel>
            <Panel title="Collected by month">
              {months.length ? (
                <ColumnChart title="Collected, build and retainer" series={[BUILD, RETAINER]} points={months.map((m) => ({ key: m.month, label: monthLabel(m.month), longLabel: monthLabel(m.month, true), values: [m.buildCents, m.retainerCents] }))} />
              ) : (
                <p className="text-ink-dim">No data yet</p>
              )}
            </Panel>
          </div>

          <section aria-label="Tax reserve" className="panel flex flex-wrap items-end justify-between gap-x-8 gap-y-4 p-6" data-testid="tax-reserve">
            <div>
              <h2 className="text-[20px]">Tax reserve</h2>
              <p className="tabular mt-2 text-[32px] leading-none font-medium text-gold">{reserve == null ? <span className="text-[16px] text-ink-dim">No data yet</span> : formatEur(reserve)}</p>
              <p className="mt-2 max-w-prose text-[14px] text-ink-dim">Still to set aside: 21% IVA plus 20% IRPF on everything collected, minus what you have moved. A guide, not tax advice.</p>
            </div>
            <ReserveTransferButton suggestedCents={reserve ?? 0} />
          </section>

          {owed.length ? (
            <section aria-label="Outstanding">
              <h2 className="mb-4 text-[20px]">Outstanding deposits and balances</h2>
              <Table caption="Outstanding deposits and balances, IVA included" data-testid="outstanding-table">
                <THead>
                  <Tr>
                    <Th>Client</Th>
                    <Th>Accepted</Th>
                    <Th numeric>Deposit</Th>
                    <Th numeric>Balance at launch</Th>
                    <Th numeric>Total with IVA</Th>
                  </Tr>
                </THead>
                <TBody>
                  {owed.map((p) => (
                    <Tr key={p.id}>
                      <Td>
                        <ClientLink client={ref(p.clients)} />
                      </Td>
                      <Td className="tabular text-ink-dim">{formatDate(p.accepted_at!)}</Td>
                      <Td numeric>{p.depositGross ? formatEur(p.depositGross) : <span className="text-ink-dim">Paid</span>}</Td>
                      <Td numeric>{p.balanceGross ? formatEur(p.balanceGross) : <span className="text-ink-dim">Paid</span>}</Td>
                      <Td numeric className="text-gold">
                        {formatEur(p.totalGross)}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </section>
          ) : null}

          {churned.length ? (
            <section aria-label="Churned retainers">
              <h2 className="mb-4 text-[20px]">Churned retainers</h2>
              <Table caption="Retainers that ended">
                <THead>
                  <Tr>
                    <Th>Client</Th>
                    <Th>Started</Th>
                    <Th>Ended</Th>
                    <Th numeric>Monthly</Th>
                  </Tr>
                </THead>
                <TBody>
                  {churned.map((s) => (
                    <Tr key={s.id}>
                      <Td>
                        <ClientLink client={ref(s.clients)} />
                      </Td>
                      <Td className="tabular text-ink-dim">{s.started_at ? formatDate(s.started_at) : "Not known"}</Td>
                      <Td className="tabular text-ink-dim">{s.canceled_at ? formatDate(s.canceled_at) : "Not known"}</Td>
                      <Td numeric>{formatEur(s.monthly_cents)}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </section>
          ) : null}

          <section aria-label="Payments">
            <h2 className="mb-4 text-[20px]">{payments.length > RECENT ? `Latest ${RECENT} of ${payments.length} payments` : "Payments"}</h2>
            <PaymentsTable rows={payments.slice(0, RECENT).map((p) => ({ ...p, client: ref(p.clients) }))} showClient empty="No payments yet" />
          </section>
        </div>
      )}
    </>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="panel min-w-0 p-6">
      <h2 className="mb-4 text-[20px]">{title}</h2>
      {children}
    </section>
  );
}

function ClientLink({ client }: { client: { slug: string; name: string } | null }) {
  return client ? (
    <Link href={`/clients/${client.slug}/money`} className="text-ink hover:text-amber">
      {client.name}
    </Link>
  ) : (
    <span className="text-ink-dim">Deleted client</span>
  );
}
