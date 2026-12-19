"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatEurExact, parseEuros } from "@/lib/format";
import { splitGross } from "@/lib/money";
import { deletePayment, linkStripeCustomer, recordPayment, setFactura, type PaymentInput } from "@/lib/money-actions";
import { dateInDays } from "@/lib/pipeline";

const KIND_LABEL = { deposit: "Deposit", balance: "Balance", retainer: "Retainer", other: "Other" } as const;

export type PaymentRow = {
  id: string;
  kind: keyof typeof KIND_LABEL;
  source: "stripe" | "manual";
  amount_cents: number;
  iva_cents: number;
  paid_at: string;
  factura_number: string | null;
  notes: string | null;
  client?: { slug: string; name: string } | null;
};

export function PaymentsTable({ rows, canDelete = false, showClient = false, empty }: { rows: PaymentRow[]; canDelete?: boolean; showClient?: boolean; empty: string }) {
  const [deleting, setDeleting] = useState<PaymentRow | null>(null);
  const columns = 7 + (showClient ? 1 : 0) + (canDelete ? 1 : 0);
  return (
    <>
      <Table caption="Payments, newest first" data-testid="payments-table">
        <THead>
          <Tr>
            <Th>Date</Th>
            {showClient ? <Th>Client</Th> : null}
            <Th>For</Th>
            <Th>Paid through</Th>
            <Th numeric>Ex-IVA</Th>
            <Th numeric>IVA</Th>
            <Th numeric>Total</Th>
            <Th>Factura number</Th>
            {canDelete ? (
              <Th>
                <span className="sr-only">Delete</span>
              </Th>
            ) : null}
          </Tr>
        </THead>
        <TBody>
          {rows.length === 0 ? <TEmpty colSpan={columns}>{empty}</TEmpty> : null}
          {rows.map((p) => (
            <Tr key={p.id}>
              <Td className="tabular whitespace-nowrap text-ink-dim">{formatDate(p.paid_at)}</Td>
              {showClient ? (
                <Td>
                  {p.client ? (
                    <Link href={`/clients/${p.client.slug}/money`} className="text-ink hover:text-amber">
                      {p.client.name}
                    </Link>
                  ) : (
                    <span className="text-ink-dim">Deleted client</span>
                  )}
                </Td>
              ) : null}
              <Td>
                {KIND_LABEL[p.kind]}
                {p.amount_cents < 0 ? " refund" : ""}
                {p.notes && p.notes !== "Refund" ? <span className="block max-w-[260px] truncate text-[12px] text-ink-dim">{p.notes}</span> : null}
              </Td>
              <Td className="whitespace-nowrap text-ink-dim">{p.source === "stripe" ? "Stripe" : "Recorded by hand"}</Td>
              <Td numeric>{formatEurExact(p.amount_cents)}</Td>
              <Td numeric className="text-ink-dim">
                {formatEurExact(p.iva_cents)}
              </Td>
              <Td numeric className="text-gold">
                {formatEurExact(p.amount_cents + p.iva_cents)}
              </Td>
              <Td>
                <FacturaCell id={p.id} value={p.factura_number} />
              </Td>
              {canDelete ? (
                <Td>
                  {p.source === "manual" ? (
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(p)} aria-label={`Delete the ${KIND_LABEL[p.kind].toLowerCase()} payment of ${formatDate(p.paid_at)}`}>
                      Delete
                    </Button>
                  ) : null}
                </Td>
              ) : null}
            </Tr>
          ))}
        </TBody>
      </Table>
      {deleting ? <DeleteDrawer p={deleting} onClose={() => setDeleting(null)} /> : null}
    </>
  );
}

/** Type the Holded or Quipu number; it saves on Enter or when you leave the field. */
function FacturaCell({ id, value }: { id: string; value: string | null }) {
  const toast = useToast();
  const router = useRouter();
  const [text, setText] = useState(value ?? "");
  const [saved, setSaved] = useState(value ?? "");
  const [pending, start] = useTransition();

  function save() {
    const next = text.trim();
    if (next === saved) return;
    start(async () => {
      const res = await setFactura(id, next);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      setSaved(next);
      toast({ tone: "ok", title: next ? `Factura ${next} saved` : "Factura number removed" });
      router.refresh();
    });
  }
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(saved);
      }}
      aria-label="Factura number"
      aria-busy={pending}
      maxLength={60}
      placeholder="Not set"
      spellCheck={false}
      className="tabular h-8 w-32 rounded-xs border border-line-hi bg-bg-deep/40 px-2 text-[13px] text-ink placeholder:text-ink-dim focus:border-amber focus:outline-none pointer-coarse:min-h-11"
    />
  );
}

function DeleteDrawer({ p, onClose }: { p: PaymentRow; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <Drawer open onClose={onClose} title="Delete this payment?" description="For payments typed in by mistake. This cannot be undone.">
      <p className="text-ink">{`${KIND_LABEL[p.kind]}, ${formatEurExact(p.amount_cents + p.iva_cents)}, ${formatDate(p.paid_at)}.`}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Keep it
        </Button>
        <Button
          variant="danger"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await deletePayment(p.id);
              toast(res.ok ? { tone: "ok", title: "Payment deleted" } : { tone: "danger", title: res.error });
              onClose();
              router.refresh();
            })
          }
        >
          Delete payment
        </Button>
      </div>
    </Drawer>
  );
}

export function RecordPaymentButton({ clientId }: { clientId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Record payment
      </Button>
      {open ? <PaymentDrawer clientId={clientId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PaymentDrawer({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const cents = parseEuros(amount);
  const split = cents && cents > 0 ? splitGross(cents) : null;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    if (!split) return setError("Enter the amount received, like 901.45.");
    start(async () => {
      const res = await recordPayment({
        clientId,
        kind: String(fd.get("kind")) as PaymentInput["kind"],
        grossCents: split.totalCents,
        refund: fd.get("refund") === "on",
        paidOn: String(fd.get("paidOn")),
        factura: String(fd.get("factura") ?? ""),
        notes: String(fd.get("notes") ?? ""),
      });
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: "Payment recorded" });
      onClose();
      router.refresh();
    });
  }

  return (
    <Drawer open onClose={onClose} title="Record payment" description="For bank transfers and cash. Stripe payments appear on their own.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Select label="For" name="kind" defaultValue="deposit" options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <Input
          label="Amount received, IVA included, €"
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          hint={split ? `${formatEurExact(split.netCents)} ex-IVA + ${formatEurExact(split.ivaCents)} IVA` : "What arrived in the account."}
        />
        <Input label="Date" name="paidOn" type="date" defaultValue={dateInDays(0)} max={dateInDays(0)} />
        <Input label="Factura number" name="factura" maxLength={60} autoComplete="off" hint="From Holded or Quipu. You can add it later." />
        <Input label="Note" name="notes" maxLength={300} autoComplete="off" />
        <label className="flex min-h-11 items-center gap-2.5 text-[14px] text-ink">
          <input type="checkbox" name="refund" className="size-4 accent-(--amber)" />
          This is a refund to the client
        </label>
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          Record payment
        </Button>
      </form>
    </Drawer>
  );
}

/** For a customer created in Stripe by hand. The hub links the ones it creates itself. */
export function StripeLink({ clientId, customerId }: { clientId: string; customerId: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState(customerId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await linkStripeCustomer(clientId, id);
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: "Stripe customer linked" });
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <p className="text-[13px] text-ink-dim">
        Stripe customer: <span className="tabular text-ink">{customerId ?? "not linked yet"}</span>
        <button type="button" onClick={() => setOpen(true)} className="ml-2 min-h-6 text-amber underline-offset-4 hover:underline">
          {customerId ? "Change" : "Link"}
        </button>
      </p>
      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Link Stripe customer" description="Only needed for a customer made in Stripe by hand. The first payment through a proposal links it for you.">
          <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
            <Input label="Customer ID" value={id} onChange={(e) => setId(e.target.value)} placeholder="cus_…" hint="In Stripe, open the customer and copy the ID." spellCheck={false} autoComplete="off" error={error ?? undefined} />
            <Button type="submit" variant="primary" loading={pending}>
              Link customer
            </Button>
          </form>
        </Drawer>
      ) : null}
    </>
  );
}
