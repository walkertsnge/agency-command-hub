"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { PriceSummary } from "@/components/proposal/price-summary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { StatusPill } from "@/components/ui/status-pill";
import { formatDate, formatEur } from "@/lib/format";
import { splitBuild, withIva } from "@/lib/money";
import { acceptProposal, declineProposal, markViewed, startCheckout } from "@/lib/proposals/public-actions";
import type { PublicProposal } from "@/lib/proposals/schema";
import type { CheckoutKind } from "@/supabase/functions/_shared/stripe";

export function PublicProposal({ token, proposal: p, justPaid, today }: { token: string; proposal: PublicProposal; justPaid: CheckoutKind | null; today: string }) {
  const accepted = p.status === "accepted";
  const build = splitBuild(p.build_cents);
  const monthly = withIva(p.monthly_cents);
  const hasBuild = p.build_cents > 0;
  const hasRetainer = p.monthly_cents > 0;

  // Counted as viewed only when a browser runs the page, not when WhatsApp fetches a preview.
  useEffect(() => {
    if (p.status === "sent") void markViewed(token);
  }, [token, p.status]);

  return (
    <div className="flex flex-col gap-8">
      <header className="mb-4">
        <p className="label mb-3">Website proposal</p>
        <h1 className="page-title text-balance">{p.business_name}</h1>
        <p className="mt-3 text-ink-dim">
          {p.package_name ? `${p.package_name} package. ` : ""}
          {accepted ? `Accepted by ${p.accepted_name} on ${formatDate(p.accepted_at!)}.` : `Valid until ${formatDate(p.expires_at)}.`}
        </p>
      </header>

      {accepted ? <NextSteps token={token} proposal={p} justPaid={justPaid} /> : null}

      <section className="panel p-6">
        <h2 className="mb-4 text-[20px] text-ink">What is included</h2>
        <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          {p.scope.map((s) => (
            <li key={s} className="flex gap-3 text-ink">
              <span aria-hidden className="mt-[11px] h-px w-4 shrink-0 bg-ink" />
              {s}
            </li>
          ))}
        </ul>
      </section>

      <div className={hasBuild && hasRetainer ? "panel grid gap-8 p-6 sm:grid-cols-2" : "panel p-6"}>
        {hasBuild ? <PriceSummary title="Website, one payment in two halves" items={p.line_items.filter((i) => i.type === "build")} netCents={p.build_cents} testId="build-price" /> : null}
        {hasRetainer ? <PriceSummary title="Every month after launch" items={p.line_items.filter((i) => i.type === "monthly")} netCents={p.monthly_cents} suffix=" / month" testId="monthly-price" /> : null}
      </div>

      <section className="panel p-6">
        <h2 className="mb-4 text-[20px] text-ink">How you pay</h2>
        <dl className="flex flex-col divide-y divide-line">
          {hasBuild ? <Term when="When you accept" what="50% deposit, so we can start." amount={formatEur(build.deposit.totalCents)} /> : null}
          {hasRetainer ? (
            <Term
              when="Before work starts"
              what={`You sign a SEPA direct debit for the monthly retainer. ${
                p.retainer_starts_on && p.retainer_starts_on > today ? `The first charge is on ${formatDate(p.retainer_starts_on)}, the planned launch.` : "The first charge is made when you sign."
              }`}
              amount={`${formatEur(monthly.totalCents)} / month`}
            />
          ) : null}
          {hasBuild ? <Term when="At launch" what="The remaining 50%." amount={formatEur(build.balance.totalCents)} /> : null}
        </dl>
        <p className="mt-4 text-[14px] text-ink-dim">
          {p.min_term_months > 0 ? `The retainer has a minimum term of ${p.min_term_months} months from launch. ` : hasRetainer ? "The retainer has no minimum term. " : ""}
          Amounts include 21% IVA. You receive a factura for every payment.
        </p>
      </section>

      {accepted ? null : <Decision token={token} business={p.business_name} />}
    </div>
  );
}

function Term({ when, what, amount }: { when: string; what: string; amount: string }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[150px_1fr_auto]">
      <dt className="font-medium text-ink">{when}</dt>
      <dd className="text-ink-dim">{what}</dd>
      <dd className="tabular text-ink sm:text-right">{amount}</dd>
    </div>
  );
}

function Decision({ token, business }: { token: string; business: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [pending, start] = useTransition();

  function accept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await acceptProposal(token, name);
      if (!res.ok) return setError(res.error);
      router.refresh();
      window.scrollTo({ top: 0 });
    });
  }

  if (declined) {
    return (
      <section className="panel p-6" role="status">
        <h2 className="text-[20px] text-ink">Thank you for letting us know.</h2>
        <p className="mt-2 text-ink-dim">If you change your mind, send us a message and we will open it again.</p>
      </section>
    );
  }

  return (
    <section className="panel p-6">
      <h2 className="text-[20px] text-ink">Accept this proposal</h2>
      <p className="mt-1 mb-5 text-ink-dim">Nothing is charged when you accept. The next screen takes you to the deposit.</p>
      <form onSubmit={accept} className="flex flex-col gap-4 sm:max-w-md" noValidate>
        <Input label="Your full name" hint={`You accept on behalf of ${business}.`} autoComplete="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} error={error ?? undefined} />
        <Button type="submit" variant="primary" size="lg" loading={pending && !declining}>
          Accept proposal
        </Button>
      </form>
      <div className="mt-5 border-t border-line pt-4 text-[14px] text-ink-dim">
        {declining ? (
          <div className="flex flex-wrap items-center gap-3">
            <span>Decline this proposal? The link will close.</span>
            <Button
              size="sm"
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await declineProposal(token);
                  if (res.ok) setDeclined(true);
                  else setError(res.error);
                })
              }
            >
              Decline
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeclining(false)}>
              Keep it open
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setDeclining(true)} className="min-h-11 underline decoration-line-hi underline-offset-4 hover:text-ink">
            This is not for me
          </button>
        )}
      </div>
    </section>
  );
}

function NextSteps({ token, proposal: p, justPaid }: { token: string; proposal: PublicProposal; justPaid: CheckoutKind | null }) {
  const deposit = splitBuild(p.build_cents).deposit;
  const monthly = withIva(p.monthly_cents);
  const steps = [
    ...(p.build_cents > 0
      ? [{ kind: "deposit" as const, title: "Pay the deposit", detail: `${formatEur(deposit.totalCents)}, IVA included. By card or bank debit.`, done: p.deposit_paid, doneText: "Deposit received", action: `Pay ${formatEur(deposit.totalCents)}` }]
      : []),
    ...(p.monthly_cents > 0
      ? [
          {
            kind: "retainer" as const,
            title: "Set up the direct debit",
            detail: `${formatEur(monthly.totalCents)} a month, IVA included. You need your IBAN. Stripe shows the time before launch as a free trial.`,
            done: p.retainer_ready,
            doneText: "Direct debit signed",
            action: "Set up direct debit",
          },
        ]
      : []),
  ];
  const left = steps.filter((s) => !s.done).length;

  return (
    <section className="panel p-6" data-testid="next-steps">
      <h2 className="text-[20px] text-ink">{left === 0 ? "All set. We can start." : left === 1 ? "One step left" : "Two steps to get started"}</h2>
      <p className="mt-1 text-ink-dim">{left === 0 ? "We will be in touch about the next step. You can keep this page for your records." : "Payments are handled by Stripe. We never see your card or bank details."}</p>
      <ol className="mt-5 flex flex-col divide-y divide-line">
        {steps.map((s) => (
          <li key={s.kind} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0">
            <div className="min-w-0 sm:max-w-sm">
              <h3 className="font-medium text-ink">{s.title}</h3>
              <p className="text-[14px] text-ink-dim">{s.detail}</p>
            </div>
            {s.done ? <StatusPill status="ok">{s.doneText}</StatusPill> : <PayButton token={token} kind={s.kind} label={s.action} confirming={justPaid === s.kind} />}
          </li>
        ))}
      </ol>
      {p.deposit_paid ? <BalanceLink token={token} p={p} /> : null}
    </section>
  );
}

function BalanceLink({ token, p }: { token: string; p: PublicProposal }) {
  const total = splitBuild(p.build_cents).balance.totalCents;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
      <p className="text-[14px] text-ink-dim sm:max-w-sm">At launch, pay the remaining {formatEur(total)} here.</p>
      <PayButton token={token} kind="balance" label="Pay the balance" confirming={false} quiet />
    </div>
  );
}

/** Bank debits take days to confirm, so a finished checkout says "being confirmed" until Stripe reports it. */
function PayButton({ token, kind, label, confirming, quiet = false }: { token: string; kind: CheckoutKind; label: string; confirming: boolean; quiet?: boolean }) {
  const [waiting, setWaiting] = useState(confirming);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (waiting) return <StatusPill status="info">Being confirmed</StatusPill>;
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant={quiet ? "secondary" : "primary"}
        loading={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const res = await startCheckout(token, kind);
            if (!res.ok) setError(res.error);
            else if ("done" in res.data) setWaiting(true);
            else window.location.assign(res.data.url);
          });
        }}
      >
        {label}
      </Button>
      {error ? (
        <p role="alert" className="max-w-xs text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
