import { notFound } from "next/navigation";
import { PaymentsTable, RecordPaymentButton, StripeLink } from "@/components/money/payments";
import { ProposalsPanel, type ProposalView } from "@/components/money/proposals-panel";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { can } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { getClient, listPackages } from "@/lib/clients/queries";
import { formatDate, formatEur } from "@/lib/format";
import { lifetimeValue, MRR_STATUSES, outstanding } from "@/lib/money-view";
import { DEPOSIT_LABEL, MANDATE_LABEL, NEEDS_PACKAGE } from "@/lib/pipeline";
import { readItems, readScope } from "@/lib/proposals/schema";
import { createClient } from "@/lib/supabase/server";

const MANDATE_TONE: Record<keyof typeof MANDATE_LABEL, Status> = { active: "ok", pending: "warn", missing: "neutral", failed: "danger", revoked: "danger" };

export default async function MoneyPage({ params }: PageProps<"/clients/[slug]/money">) {
  const { slug } = await params;
  const client = await getClient(slug);
  if (!client) notFound();
  const supabase = await createClient();
  const [packages, profile, proposalsQ, paymentsQ, subsQ] = await Promise.all([
    listPackages(),
    getProfile(),
    supabase.from("proposals").select("*").eq("client_id", client.id).order("created_at", { ascending: false }),
    supabase.from("payments").select("id, kind, source, amount_cents, iva_cents, paid_at, factura_number, notes, proposal_id").eq("client_id", client.id).order("paid_at", { ascending: false }),
    supabase.from("subscriptions").select("monthly_cents, status, min_term_end").eq("client_id", client.id),
  ]);
  if (proposalsQ.error || paymentsQ.error || subsQ.error) throw new Error("Could not load the client's money");

  const now = new Date().toISOString();
  const proposals: ProposalView[] = proposalsQ.data.map((p) => ({
    id: p.id,
    // A link past its date is closed for the client even if nobody closed it here.
    status: (p.status === "sent" || p.status === "viewed") && Date.parse(p.expires_at!) < Date.parse(now) ? "expired" : p.status,
    url: p.public_origin ? `${p.public_origin}/proposal/${p.token}` : null,
    packageId: p.package_id,
    packageName: p.package_name,
    items: readItems(p.line_items),
    scope: readScope(p.scope),
    buildCents: p.build_cents,
    monthlyCents: p.monthly_cents,
    minTermMonths: p.min_term_months,
    retainerStartsOn: p.retainer_starts_on,
    createdAt: p.created_at,
    sentAt: p.sent_at,
    viewedAt: p.viewed_at,
    acceptedAt: p.accepted_at,
    acceptedName: p.accepted_name,
    declinedAt: p.declined_at,
    expiresAt: p.expires_at,
  }));
  const payments = paymentsQ.data;
  const accepted = proposalsQ.data.filter((p) => p.status === "accepted").sort((a, b) => b.accepted_at!.localeCompare(a.accepted_at!))[0];
  const owed = accepted ? outstanding(accepted.build_cents, payments.filter((p) => !p.proposal_id || p.proposal_id === accepted.id)) : null;
  const value = lifetimeValue(payments);
  const active = subsQ.data.filter((s) => MRR_STATUSES.includes(s.status));
  const mandateTone = client.mandate_status === "missing" && NEEDS_PACKAGE.includes(client.stage) ? "warn" : MANDATE_TONE[client.mandate_status];
  const termEnd = active.map((s) => s.min_term_end).filter((d) => d != null).sort().at(-1);
  const owedNote = owed ? [owed.depositGross ? `deposit ${formatEur(owed.depositGross)}` : "", owed.balanceGross ? `balance ${formatEur(owed.balanceGross)}` : ""].filter(Boolean).join(", ") : "";
  const none = <span className="text-[15px] text-ink-dim">No data yet</span>;

  return (
    <div className="flex flex-col gap-6">
      <dl className="panel grid grid-cols-2 gap-x-6 gap-y-5 p-5 lg:grid-cols-5" data-testid="money-facts">
        <Fact label="Deposit">
          <StatusPill status={client.deposit_status === "paid" ? "ok" : client.deposit_status === "requested" ? "warn" : "neutral"}>{DEPOSIT_LABEL[client.deposit_status]}</StatusPill>
        </Fact>
        <Fact label="SEPA mandate">
          <StatusPill status={mandateTone}>{MANDATE_LABEL[client.mandate_status]}</StatusPill>
        </Fact>
        <Fact label="Outstanding, with IVA" note={owedNote}>
          {owed ? formatEur(owed.totalGross) : none}
        </Fact>
        <Fact label="Retainer, ex-IVA" note={termEnd ? `minimum term to ${formatDate(termEnd)}` : undefined}>
          {subsQ.data.length ? `${formatEur(active.reduce((n, s) => n + s.monthly_cents, 0))}/mo` : none}
        </Fact>
        <Fact label="Lifetime value, ex-IVA">{value == null ? none : formatEur(value)}</Fact>
      </dl>

      <ProposalsPanel client={client} proposals={proposals} packages={packages} whatsapp={client.whatsapp ?? client.phone} />

      <section aria-label="Payments">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg">Payments</h2>
          <RecordPaymentButton clientId={client.id} />
        </div>
        <PaymentsTable rows={payments} canDelete={can(profile?.role, "delete_records")} empty="No payments yet" />
        <div className="mt-3">
          <StripeLink clientId={client.id} customerId={client.stripe_customer_id} />
        </div>
      </section>
    </div>
  );
}

function Fact({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="tabular mt-1.5 text-[20px] leading-7 text-gold">
        {children}
        {note ? <span className="mt-0.5 block text-[12px] leading-4 text-ink-dim">{note}</span> : null}
      </dd>
    </div>
  );
}
