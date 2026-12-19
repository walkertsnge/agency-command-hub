import { createHmac, randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { DB_URL } from "./helpers";

/**
 * M4 acceptance: the same signed webhook delivered twice counts once.
 * Calls the real stripe-webhook Edge Function (served in CI) with events signed the way Stripe
 * signs them, using a throwaway secret. Nothing here talks to Stripe.
 */
const FUNCTIONS_URL = process.env.FUNCTIONS_URL;
const SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const enabled = Boolean(DB_URL && FUNCTIONS_URL && SECRET);

const run = randomBytes(6).toString("hex");
const customer = `cus_${run}`;

async function withDb<T>(fn: (db: pg.Client) => Promise<T>) {
  const db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

function deliver(event: unknown, secret = SECRET!) {
  const body = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return fetch(`${FUNCTIONS_URL}/stripe-webhook`, { method: "POST", body, headers: { "Content-Type": "application/json", "stripe-signature": `t=${t},v1=${v1}` } });
}

describe.skipIf(!enabled)("stripe-webhook Edge Function", () => {
  afterAll(async () => {
    await withDb(async (db) => {
      await db.query("delete from public.payments where stripe_object_id = $1", [`in_${run}`]);
      await db.query("delete from public.stripe_events where id like $1", [`evt_${run}%`]);
      await db.query("delete from public.clients where stripe_customer_id = $1", [customer]);
    });
  });

  it("refuses a wrong signature and stores nothing", async () => {
    const res = await deliver({ id: `evt_${run}_bad`, object: "event", type: "invoice.paid" }, "whsec_wrong");
    expect(res.status).toBe(400);
    const { rows } = await withDb((db) => db.query("select 1 from public.stripe_events where id = $1", [`evt_${run}_bad`]));
    expect(rows).toHaveLength(0);
  });

  it("books a payment once when the same event is delivered twice", async () => {
    const created = Math.floor(Date.now() / 1000);
    await withDb((db) => db.query("insert into public.clients (slug, business_name, stripe_customer_id) values ($1, 'Webhook Test', $2)", [`webhook-${run}`, customer]));
    const event = {
      id: `evt_${run}`,
      object: "event",
      type: "invoice.paid",
      created,
      livemode: false,
      data: { object: { id: `in_${run}`, customer, currency: "eur", amount_paid: 18_029, parent: { subscription_details: { subscription: `sub_${run}` } }, status_transitions: { paid_at: created } } },
    };

    const first = await deliver(event);
    expect(first.status, await first.clone().text()).toBe(200);
    expect(await first.json()).toEqual({ received: true, duplicate: false });
    const second = await deliver(event);
    expect(await second.json()).toEqual({ received: true, duplicate: true });

    const booked = () =>
      withDb(async (db) => (await db.query("select kind::text, amount_cents::int as net, iva_cents::int as iva from public.payments where stripe_object_id = $1", [`in_${run}`])).rows);
    await expect.poll(booked, { timeout: 15_000 }).toEqual([{ kind: "retainer", net: 14_900, iva: 3_129 }]);
  });
});
