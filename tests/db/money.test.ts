import { randomBytes } from "node:crypto";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

const id = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;
const now = () => Math.floor(Date.now() / 1000);

async function createClientRow(db: pg.Client, customer: string | null = null) {
  const slug = `money-${randomBytes(4).toString("hex")}`;
  const { rows } = await db.query("insert into public.clients (slug, business_name, stripe_customer_id) values ($1, 'Test Reformas', $2) returning id", [slug, customer]);
  return rows[0].id as string;
}

const CORE = [
  { label: "Core website", type: "build", cents: 149_000 },
  { label: "Core retainer", type: "monthly", cents: 14_900 },
];

async function createProposal(db: pg.Client, clientId: string, items: unknown = CORE) {
  const token = randomBytes(32).toString("hex");
  const { rows } = await db.query(
    `insert into public.proposals (client_id, token, package_name, package_id, line_items, scope, min_term_months)
     values ($1, $2, 'Core', (select id from public.packages where key = 'core'), $3, '["5 to 7 pages"]', 12) returning id, build_cents, monthly_cents`,
    [clientId, token, JSON.stringify(items)],
  );
  return { id: rows[0].id as string, token, build: Number(rows[0].build_cents), monthly: Number(rows[0].monthly_cents) };
}

const send = (db: pg.Client, proposalId: string, expires = "now() + interval '14 days'") =>
  db.query(`update public.proposals set status = 'sent', sent_at = now(), expires_at = ${expires}, public_origin = 'https://hub.example.com' where id = $1`, [proposalId]);

async function asAnon(db: pg.Client) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', '{\"role\":\"anon\"}', true)");
  await db.query("set local role anon");
}

/** Stores and processes an event the way the webhook does. */
async function deliver(db: pg.Client, type: string, object: Record<string, unknown>, opts: { id?: string; created?: number } = {}) {
  await db.query("reset role");
  await db.query("set local role service_role");
  const event = { id: opts.id ?? id("evt"), type, created: opts.created ?? now(), livemode: false, data: { object } };
  const stored = await db.query("select public.stripe_store_event($1) as fresh", [event]);
  const done = await db.query("select public.stripe_process_event($1) as outcome", [event.id]);
  await db.query("reset role");
  return { fresh: stored.rows[0].fresh as boolean, outcome: done.rows[0].outcome as string, id: event.id };
}

const deposit = (customer: string, proposalId: string, gross = 90_145) => ({
  id: id("pi"),
  customer,
  currency: "eur",
  amount_received: gross,
  metadata: { kind: "deposit", proposal_id: proposalId },
});

const subscription = (customer: string, proposalId: string, over: Record<string, unknown> = {}) => ({
  id: id("sub"),
  customer,
  status: "trialing",
  start_date: now(),
  trial_end: now() + 30 * 86_400,
  ended_at: null,
  default_payment_method: "pm_sepa",
  payment_settings: { payment_method_types: ["sepa_debit"] },
  metadata: { kind: "retainer", proposal_id: proposalId, min_term_months: "12" },
  items: { data: [{ quantity: 1, price: { unit_amount: 18_029, recurring: { interval: "month", interval_count: 1 } } }] },
  ...over,
});

const payments = async (db: pg.Client, clientId: string) =>
  (await db.query("select kind::text, amount_cents::int as net, iva_cents::int as iva from public.payments where client_id = $1 order by amount_cents desc", [clientId])).rows;

describe.skipIf(!DB_URL)("proposals", () => {
  it("totals come from the line items, and the terms lock once sent", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      await actAs(db, owner);
      const p = await createProposal(db, client, [...CORE, { label: "Discount", type: "build", cents: -10_000 }]);
      expect(p).toMatchObject({ build: 139_000, monthly: 14_900 });

      const bad = await tryQuery(db, "update public.proposals set line_items = '[{\"label\":\"x\",\"type\":\"build\",\"cents\":\"lots\"}]' where id = $1", [p.id]);
      expect(bad.error?.code).toBe("22023");
      await send(db, p.id);
      const locked = await tryQuery(db, "update public.proposals set line_items = '[]' where id = $1", [p.id]);
      expect(locked.error?.message).toMatch(/proposal_locked/);
      const forged = await tryQuery(db, "update public.proposals set status = 'accepted', accepted_at = now() where id = $1", [p.id]);
      expect(forged.error?.code).toBe("42501");

      const log = await db.query("select action_type, approved_by from public.approval_log where client_id = $1", [client]);
      expect(log.rows).toEqual([{ action_type: "proposal_sent", approved_by: owner }]);
    });
  });

  it("the client reads, views and accepts with the token alone; Won stays a person's decision", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const p = await createProposal(db, client);
      await asAnon(db);
      const draft = await db.query("select public.proposal_get($1) as p", [p.token]);
      expect(draft.rows[0].p).toBeNull();

      await db.query("reset role");
      await send(db, p.id);
      await asAnon(db);
      const direct = await tryQuery(db, "select id from public.proposals");
      expect(direct.rowCount).toBe(0);
      const got = await db.query("select public.proposal_get($1) as p", [p.token]);
      expect(got.rows[0].p).toMatchObject({ business_name: "Test Reformas", build_cents: 149_000, status: "sent", deposit_paid: false });

      await db.query("select public.proposal_mark_viewed($1)", [p.token]);
      const noName = await tryQuery(db, "select public.proposal_accept($1, ' ')", [p.token]);
      expect(noName.error?.code).toBe("22023");
      const ok = await db.query("select public.proposal_accept($1, 'Ana Ruiz') as ok", [p.token]);
      expect(ok.rows[0].ok).toBe(true);

      await db.query("reset role");
      const { rows } = await db.query(
        "select p.status::text, p.accepted_name, p.viewed_at is not null as viewed, c.stage::text, c.deposit_status::text from public.proposals p join public.clients c on c.id = p.client_id where p.id = $1",
        [p.id],
      );
      expect(rows[0]).toEqual({ status: "accepted", accepted_name: "Ana Ruiz", viewed: true, stage: "lead", deposit_status: "requested" });
      const alert = await db.query("select rule from public.alerts where rule <> 'follow_up_due' and client_id = $1 and resolved_at is null", [client]);
      expect(alert.rows).toEqual([{ rule: "proposal_accepted" }]);

      const owner = await createMember(db, "owner");
      await actAs(db, owner);
      await db.query("update public.clients set stage = 'won' where id = $1", [client]);
      await db.query("reset role");
      const after = await db.query("select count(*)::int as n from public.alerts where rule = 'proposal_accepted' and client_id = $1 and resolved_at is null", [client]);
      expect(after.rows[0].n).toBe(0);
    });
  });

  it("an expired or unknown link shows nothing and cannot be accepted", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const p = await createProposal(db, client);
      await send(db, p.id, "now() - interval '1 minute'");
      await asAnon(db);
      for (const token of [p.token, "0".repeat(64)]) {
        const got = await db.query("select public.proposal_get($1) as p, public.proposal_accept($1, 'Ana Ruiz') as ok, public.proposal_decline($1) as no", [token]);
        expect(got.rows[0]).toEqual({ p: null, ok: false, no: false });
      }
    });
  });
});

describe.skipIf(!DB_URL)("Stripe events", () => {
  it("M4: a deposit and a SEPA retainer are booked once, however often the webhook is replayed", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);

      const paid = deposit(customer, p.id);
      const first = await deliver(db, "payment_intent.succeeded", paid);
      expect(first).toMatchObject({ fresh: true, outcome: "applied" });
      const replay = await deliver(db, "payment_intent.succeeded", paid, { id: first.id });
      expect(replay).toMatchObject({ fresh: false, outcome: "already" });
      // The same payment under another event id is still one payment.
      expect((await deliver(db, "payment_intent.succeeded", paid)).outcome).toBe("duplicate");
      expect(await payments(db, client)).toEqual([{ kind: "deposit", net: 74_500, iva: 15_645 }]);

      const sub = subscription(customer, p.id);
      const created = await deliver(db, "customer.subscription.created", sub);
      await deliver(db, "customer.subscription.created", sub, { id: created.id });
      const { rows } = await db.query(
        "select monthly_cents::int as monthly, status, proposal_id, min_term_end = (to_timestamp($2) + interval '12 months')::date as term from public.subscriptions where client_id = $1",
        [client, sub.trial_end],
      );
      expect(rows).toEqual([{ monthly: 14_900, status: "trialing", proposal_id: p.id, term: true }]);

      const c = await db.query("select deposit_status::text, mandate_status::text from public.clients where id = $1", [client]);
      expect(c.rows[0]).toEqual({ deposit_status: "paid", mandate_status: "active" });
    });
  });

  it("books retainer invoices, ignores the €0 one, and alerts on a failed one until it is paid", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const invoice = { id: id("in"), customer, currency: "eur", amount_due: 18_029, amount_paid: 18_029, parent: { subscription_details: { subscription: "sub_1" } }, status_transitions: { paid_at: now() } };
      expect((await deliver(db, "invoice.paid", { ...invoice, id: id("in"), amount_paid: 0 })).outcome).toBe("ignored");
      const open = () => db.query("select severity::text, message from public.alerts where client_id = $1 and rule = 'payment_failed' and resolved_at is null", [client]);

      await deliver(db, "invoice.payment_failed", invoice);
      expect((await open()).rows).toEqual([{ severity: "critical", message: "Test Reformas: payment of €180.29 failed" }]);
      await deliver(db, "invoice.paid", invoice);
      expect((await open()).rows).toEqual([]);
      expect(await payments(db, client)).toEqual([{ kind: "retainer", net: 14_900, iva: 3_129 }]);
    });
  });

  it("keeps the latest subscription state when events arrive out of order", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);
      const sub = subscription(customer, p.id);
      const t = now();
      const status = async () => (await db.query("select status from public.subscriptions where client_id = $1", [client])).rows[0].status;

      await deliver(db, "customer.subscription.updated", sub, { created: t });
      expect((await deliver(db, "customer.subscription.created", { ...sub, status: "incomplete" }, { created: t })).outcome).toBe("stale");
      expect(await status()).toBe("trialing");
      await deliver(db, "customer.subscription.deleted", { ...sub, status: "canceled", ended_at: t + 10 }, { created: t + 10 });
      expect((await deliver(db, "customer.subscription.updated", sub, { created: t + 5 })).outcome).toBe("stale");
      expect(await status()).toBe("canceled");
    });
  });

  it("signing the direct debit in Checkout and later revoking it both reach the client", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);
      const mandate = async () => (await db.query("select mandate_status::text from public.clients where id = $1", [client])).rows[0].mandate_status;
      await deliver(db, "checkout.session.completed", { id: id("cs"), mode: "subscription", customer, payment_status: "no_payment_required", payment_method_types: ["sepa_debit"], metadata: { kind: "retainer", proposal_id: p.id } });
      expect(await mandate()).toBe("active");
      await deliver(db, "customer.subscription.created", subscription(customer, p.id, { default_payment_method: "pm_x" }));
      await deliver(db, "mandate.updated", { id: id("mandate"), payment_method: "pm_x", status: "inactive" });
      expect(await mandate()).toBe("revoked");
    });
  });

  it("books only the new part of each refund, with its IVA", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);
      const paid = deposit(customer, p.id);
      const charge = { id: id("ch"), customer, currency: "eur", payment_intent: paid.id, amount: 90_145, created: now() };

      expect((await deliver(db, "charge.refunded", { ...charge, amount_refunded: 12_100 })).outcome).toBe("error"); // arrived before the payment
      await deliver(db, "payment_intent.succeeded", paid);
      await db.query("select private.stripe_process_pending()");
      expect(await payments(db, client)).toEqual([
        { kind: "deposit", net: 74_500, iva: 15_645 },
        { kind: "deposit", net: -10_000, iva: -2_100 },
      ]);

      await deliver(db, "charge.refunded", { ...charge, amount_refunded: 90_145 });
      const sum = await db.query("select sum(amount_cents)::int as net, sum(iva_cents)::int as iva from public.payments where client_id = $1", [client]);
      expect(sum.rows[0].net + sum.rows[0].iva).toBe(0);
      const c = await db.query("select deposit_status::text from public.clients where id = $1", [client]);
      expect(c.rows[0].deposit_status).toBe("requested");
    });
  });

  it("money from a customer nobody linked raises an alert and is booked once linked", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db);
      const r = await deliver(db, "invoice.paid", { id: id("in"), customer, currency: "eur", amount_paid: 12_100, status_transitions: { paid_at: now() } });
      expect(r.outcome).toBe("unlinked");
      const open = async () => (await db.query("select count(*)::int as n from public.alerts where rule = 'stripe_unlinked' and entity_ref = $1 and resolved_at is null", [`stripe:${customer}`])).rows[0].n;
      expect(await open()).toBe(1);

      const owner = await createMember(db, "owner");
      await actAs(db, owner);
      await db.query("update public.clients set stripe_customer_id = $2 where id = $1", [client, customer]);
      await db.query("reset role");
      expect(await open()).toBe(0);
      expect(await payments(db, client)).toEqual([{ kind: "other", net: 10_000, iva: 2_100 }]);
    });
  });

  it("never books another currency as euros", async () => {
    await inRollback(async (db) => {
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);
      expect((await deliver(db, "payment_intent.succeeded", { ...deposit(customer, p.id), currency: "usd" })).outcome).toBe("error");
      expect(await payments(db, client)).toEqual([]);
    });
  });

  it("only the service role can store or process events", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      await actAs(db, owner);
      expect((await tryQuery(db, "select public.stripe_store_event('{}')")).error?.code).toBe("42501");
      expect((await tryQuery(db, "select public.stripe_process_event('evt_1')")).error?.code).toBe("42501");
      const { rows } = await db.query("select count(*)::int as n from public.stripe_events");
      expect(rows[0].n).toBe(0);
    });
  });
});

describe.skipIf(!DB_URL)("manual payments", () => {
  it("a person records them in their own name; amounts cannot be edited later, the factura number can", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      const client = await createClientRow(db);
      await actAs(db, partner);
      const { rows } = await db.query(
        "insert into public.payments (client_id, source, kind, amount_cents, iva_cents, paid_at) values ($1, 'manual', 'deposit', 74500, 15645, now()) returning id, recorded_by",
        [client],
      );
      expect(rows[0].recorded_by).toBe(partner);
      const c = await db.query("select deposit_status::text from public.clients where id = $1", [client]);
      expect(c.rows[0].deposit_status).toBe("paid");
      const log = await db.query("select action_type from public.approval_log where client_id = $1", [client]);
      expect(log.rows).toEqual([{ action_type: "payment_recorded" }]);

      expect((await tryQuery(db, "update public.payments set factura_number = 'F-2026-014' where id = $1", [rows[0].id])).error).toBeNull();
      expect((await tryQuery(db, "update public.payments set amount_cents = 1 where id = $1", [rows[0].id])).error?.code).toBe("42501");
    });
  });

  it("nobody can forge or delete a Stripe payment, or write a subscription by hand", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const customer = id("cus");
      const client = await createClientRow(db, customer);
      const p = await createProposal(db, client);
      await deliver(db, "payment_intent.succeeded", deposit(customer, p.id));
      await actAs(db, owner);
      const forged = await tryQuery(db, "insert into public.payments (client_id, source, kind, amount_cents, paid_at) values ($1, 'stripe', 'deposit', 1, now())", [client]);
      expect(forged.error?.code).toBe("42501");
      const gone = await tryQuery(db, "delete from public.payments where client_id = $1", [client]);
      expect(gone.error?.code).toBe("42501");
      const sub = await tryQuery(db, "insert into public.subscriptions (client_id, monthly_cents, status) values ($1, 14900, 'active')", [client]);
      expect(sub.error?.code).toBe("42501");
    });
  });
});
