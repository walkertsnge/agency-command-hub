import { describe, expect, it, vi } from "vitest";
import { catchUp, checkKey, firstCharge, handleWebhook, openCheckout, sessionParams, type ProposalRow, type StripeApi, type StripeEvent } from "@/supabase/functions/_shared/stripe";

const NOW = Date.parse("2027-01-10T15:30:00Z");
const TOKEN = "a".repeat(64);
const proposal = (over: Partial<ProposalRow> = {}): ProposalRow => ({
  id: "prop-1",
  client_id: "client-1",
  token: TOKEN,
  package_name: "Core",
  build_cents: 149_000,
  monthly_cents: 14_900,
  min_term_months: 12,
  retainer_starts_on: "2027-02-01",
  public_origin: "https://hub.example.com",
  checkout: {},
  ...over,
});

describe("checkKey", () => {
  it("refuses a live key until live mode is switched on", () => {
    expect(checkKey("rk_test_123", false)).toBe("rk_test_123");
    expect(checkKey(undefined, false)).toBeNull();
    expect(() => checkKey("rk_live_123", false)).toThrow(/live mode is off/);
    expect(checkKey("rk_live_123", true)).toBe("rk_live_123");
  });
});

describe("firstCharge", () => {
  const iso = (d: string | null) => {
    const s = firstCharge(d, NOW);
    return s && new Date(s * 1000).toISOString();
  };
  it("is the planned launch, at least 48 hours away, or now when the launch has passed", () => {
    expect(iso("2027-02-01")).toBe("2027-02-01T09:00:00.000Z");
    expect(iso("2027-01-12")).toBe("2027-01-13T09:00:00.000Z"); // under 48 h: Stripe would refuse it
    expect(iso("2027-01-05")).toBeNull();
    expect(iso(null)).toBeNull();
  });
});

describe("sessionParams", () => {
  it("charges the deposit with IVA, in euros, tagged for the webhook", () => {
    const p = sessionParams("deposit", proposal(), "cus_1", NOW) as Record<string, never> & { line_items: { price_data: { unit_amount: number; currency: string; product_data: { description: string } } }[] };
    expect(p.line_items[0].price_data).toMatchObject({ currency: "eur", unit_amount: 90_145, product_data: { description: "€745.00 + 21% IVA €156.45" } });
    expect(p).toMatchObject({ mode: "payment", customer: "cus_1", payment_intent_data: { metadata: { proposal_id: "prop-1", kind: "deposit" } } });
  });

  it("sets up the retainer as a SEPA-only monthly subscription that starts at launch", () => {
    const p = sessionParams("retainer", proposal(), "cus_1", NOW);
    expect(p).toMatchObject({
      mode: "subscription",
      allowed_payment_method_types: ["sepa_debit"],
      line_items: [{ price_data: { unit_amount: 18_029, recurring: { interval: "month" } } }],
      subscription_data: { trial_end: Date.parse("2027-02-01T09:00:00Z") / 1000, metadata: { min_term_months: "12" } },
    });
  });
});

/** PostgREST stand-in: answers by table name. */
function fakes(tables: Record<string, unknown[]>, session?: { status: string }) {
  const select = vi.fn(async (q: string) => tables[q.split("?")[0]] ?? []);
  const update = vi.fn(async () => {});
  const create = vi.fn(async () => ({ id: "cs_new", url: "https://checkout.stripe.com/new", status: "open" }));
  const customers = vi.fn(async () => ({ id: "cus_new" }));
  const stripe = {
    customers: { create: customers },
    checkout: { sessions: { create, retrieve: vi.fn(async () => ({ id: "cs_old", url: "https://checkout.stripe.com/old", ...session })) } },
  } as unknown as StripeApi;
  return { db: { select, update } as unknown as Parameters<typeof openCheckout>[0], stripe, create, customers, update };
}
const client = { id: "client-1", business_name: "Sol Pools", email: null, stripe_customer_id: null };

describe("openCheckout", () => {
  it("creates the customer and one session, and remembers both", async () => {
    const f = fakes({ proposals: [proposal()], clients: [client] });
    expect(await openCheckout(f.db, f.stripe, TOKEN, "deposit", NOW)).toEqual({ status: "open", url: "https://checkout.stripe.com/new" });
    expect(f.customers).toHaveBeenCalledWith({ name: "Sol Pools", metadata: { client_id: "client-1" } }, { idempotencyKey: `customer-client-1-${NOW / 60_000}` });
    expect(f.create).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_new" }), { idempotencyKey: `prop-1-deposit-first-${NOW / 60_000}` });
    expect(f.update).toHaveBeenCalledWith("clients", "client-1", { stripe_customer_id: "cus_new" });
    expect(f.update).toHaveBeenCalledWith("proposals", "prop-1", { checkout: { deposit: { id: "cs_new" } } });
  });

  it("returns the open session again, and replaces an expired one", async () => {
    const p = proposal({ checkout: { deposit: { id: "cs_old" } } });
    const open = fakes({ proposals: [p], clients: [client] }, { status: "open" });
    expect(await openCheckout(open.db, open.stripe, TOKEN, "deposit", NOW)).toEqual({ status: "open", url: "https://checkout.stripe.com/old" });
    expect(open.create).not.toHaveBeenCalled();

    const expired = fakes({ proposals: [p], clients: [{ ...client, stripe_customer_id: "cus_1" }] }, { status: "expired" });
    await openCheckout(expired.db, expired.stripe, TOKEN, "deposit", NOW);
    expect(expired.create).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_1" }), { idempotencyKey: `prop-1-deposit-cs_old-${NOW / 60_000}` });
    expect(expired.customers).not.toHaveBeenCalled();
  });

  it("never charges twice: booked, or completed with the webhook still on its way", async () => {
    const booked = fakes({ proposals: [proposal()], payments: [{ kind: "deposit", amount_cents: 74_500 }] });
    expect(await openCheckout(booked.db, booked.stripe, TOKEN, "deposit", NOW)).toEqual({ status: "done" });
    const waiting = fakes({ proposals: [proposal({ checkout: { deposit: { id: "cs_old" } } })] }, { status: "complete" });
    expect(await openCheckout(waiting.db, waiting.stripe, TOKEN, "deposit", NOW)).toEqual({ status: "done" });
    const active = fakes({ proposals: [proposal()], subscriptions: [{ status: "trialing" }] });
    expect(await openCheckout(active.db, active.stripe, TOKEN, "retainer", NOW)).toEqual({ status: "done" });
    for (const f of [booked, waiting, active]) expect(f.create).not.toHaveBeenCalled();
  });

  it("lets the client try again after a failed payment", async () => {
    const f = fakes({ proposals: [proposal({ checkout: { deposit: { id: "cs_old" } } })], clients: [client], alerts: [{ id: "a" }] }, { status: "complete" });
    expect((await openCheckout(f.db, f.stripe, TOKEN, "deposit", NOW)).status).toBe("open");
  });

  it("opens one page for a double click, but asks Stripe afresh a minute later", async () => {
    const f = fakes({ proposals: [proposal()], clients: [{ ...client, stripe_customer_id: "cus_1" }] });
    for (const at of [NOW, NOW + 2_000, NOW + 60_000]) await openCheckout(f.db, f.stripe, TOKEN, "retainer", at);
    const [first, again, later] = f.create.mock.calls.map((c) => (c as unknown[])[1]);
    expect(again).toEqual(first);
    expect(later).not.toEqual(first);
  });

  it("offers nothing for an unaccepted proposal, a bad token, or a balance before the deposit", async () => {
    const none = fakes({});
    expect(await openCheckout(none.db, none.stripe, TOKEN, "deposit", NOW)).toEqual({ status: "unavailable" });
    expect(await openCheckout(none.db, none.stripe, "x&status=eq.draft", "deposit", NOW)).toEqual({ status: "unavailable" });
    const early = fakes({ proposals: [proposal()] });
    expect(await openCheckout(early.db, early.stripe, TOKEN, "balance", NOW)).toEqual({ status: "unavailable" });
  });
});

describe("handleWebhook", () => {
  const event = { id: "evt_1", type: "invoice.paid", livemode: false };
  const post = () => new Request("https://x/stripe-webhook", { method: "POST", body: JSON.stringify(event), headers: { "stripe-signature": "sig" } });
  function deps(over: { fresh?: boolean; verify?: () => Promise<StripeEvent>; rpc?: () => Promise<unknown> } = {}) {
    const rpc = vi.fn(over.rpc ?? (async (name: string) => (name === "stripe_store_event" ? (over.fresh ?? true) : "applied")));
    const deferred: Promise<unknown>[] = [];
    return { rpc, deferred, args: { db: { rpc } as never, verify: over.verify ?? (async () => event), defer: (w: Promise<unknown>) => void deferred.push(w), allowLive: false } };
  }

  it("stores, answers, then processes", async () => {
    const d = deps();
    const res = await handleWebhook(post(), d.args);
    expect(await res.json()).toEqual({ received: true, duplicate: false });
    await Promise.all(d.deferred);
    expect(d.rpc.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["stripe_store_event", "stripe_process_event"]);
  });

  it("does nothing with a replay, a forged signature or a live event", async () => {
    const replay = deps({ fresh: false });
    expect((await handleWebhook(post(), replay.args)).status).toBe(200);
    expect(replay.deferred).toHaveLength(0);
    const forged = deps({ verify: async () => Promise.reject(new Error("no match")) });
    expect((await handleWebhook(post(), forged.args)).status).toBe(400);
    expect(forged.rpc).not.toHaveBeenCalled();
    const live = deps({ verify: async () => ({ ...event, livemode: true }) });
    expect((await handleWebhook(post(), live.args)).status).toBe(400);
    expect(live.rpc).not.toHaveBeenCalled();
  });

  it("asks Stripe to retry when the event could not be stored", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleWebhook(post(), deps({ rpc: async () => Promise.reject(new Error("down")) }).args)).status).toBe(500);
  });
});

describe("catchUp", () => {
  it("processes only the events the webhook missed", async () => {
    async function* events() {
      yield { id: "evt_known", type: "invoice.paid", livemode: false };
      yield { id: "evt_missed", type: "invoice.paid", livemode: false };
    }
    const rpc = vi.fn(async (name: string, a: Record<string, unknown>) => (name === "stripe_store_event" ? (a.p_event as StripeEvent).id === "evt_missed" : "applied"));
    expect(await catchUp({ rpc }, events())).toEqual({ seen: 2, missed: 1 });
    expect(rpc).toHaveBeenCalledWith("stripe_process_event", { p_event_id: "evt_missed" });
  });
});
