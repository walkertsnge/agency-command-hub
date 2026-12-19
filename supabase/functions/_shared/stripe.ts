/**
 * Stripe logic without the runtime: the entry files create the official client and pass it in,
 * so this can be tested in Node. Only the few calls used here are typed.
 */
import type { Db } from "./job.ts";
import { splitBuild, withIva, type Amount } from "./money.ts";

export type Session = { id: string; url: string | null; status: string | null; payment_status?: string | null };
export type StripeApi = {
  customers: { create(params: Record<string, unknown>, options?: { idempotencyKey?: string }): Promise<{ id: string }> };
  checkout: {
    sessions: {
      create(params: Record<string, unknown>, options?: { idempotencyKey?: string }): Promise<Session>;
      retrieve(id: string): Promise<Session>;
    };
  };
};
export type StripeEvent = { id: string; type: string; livemode: boolean };

/** Everything the hub acts on. The webhook endpoint and the daily catch-up use the same list. */
export const EVENT_TYPES = [
  "payment_intent.succeeded",
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.refunded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "mandate.updated",
] as const;

/** Test mode until the owner says otherwise: a live key is refused unless STRIPE_ALLOW_LIVE is "true". */
export function checkKey(key: string | undefined, allowLive: boolean): string | null {
  if (!key) return null;
  if (!/^(sk|rk)_test_/.test(key) && !allowLive) throw new Error("STRIPE_SECRET_KEY is not a test key and live mode is off");
  return key;
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------
type WebhookDeps = {
  db: Pick<Db, "rpc">;
  /** Checks the signature with Stripe's own code and returns the event; throws when it is not genuine. */
  verify(body: string, signature: string): Promise<StripeEvent>;
  /** Keeps the function alive for work after the response (EdgeRuntime.waitUntil). */
  defer(work: Promise<unknown>): void;
  allowLive: boolean;
};

/** Verify, store, answer, then process. A stored event that fails is retried by pg_cron. */
export async function handleWebhook(req: Request, { db, verify, defer, allowLive }: WebhookDeps): Promise<Response> {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const body = await req.text();
  let event: StripeEvent;
  try {
    event = await verify(body, req.headers.get("stripe-signature") ?? "");
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.livemode && !allowLive) return new Response("Live events are switched off", { status: 400 });

  let fresh: unknown;
  try {
    fresh = await db.rpc("stripe_store_event", { p_event: JSON.parse(body) });
  } catch (e) {
    console.error("stripe_store_event", (e as Error).message);
    return new Response("Could not store the event", { status: 500 }); // Stripe will send it again
  }
  if (fresh) defer(db.rpc("stripe_process_event", { p_event_id: event.id }).catch((e: Error) => console.error("stripe_process_event", e.message)));
  return Response.json({ received: true, duplicate: !fresh });
}

/** Stores and processes every event Stripe knows about that the webhook never delivered. */
export async function catchUp(db: Pick<Db, "rpc">, events: AsyncIterable<StripeEvent>) {
  let seen = 0;
  let missed = 0;
  for await (const event of events) {
    seen++;
    if (await db.rpc("stripe_store_event", { p_event: event })) {
      missed++;
      await db.rpc("stripe_process_event", { p_event_id: event.id });
    }
  }
  return { seen, missed };
}

// ---------------------------------------------------------------------------
// Checkout for an accepted proposal
// ---------------------------------------------------------------------------
export const CHECKOUT_KINDS = ["deposit", "balance", "retainer"] as const;
export type CheckoutKind = (typeof CHECKOUT_KINDS)[number];

export type ProposalRow = {
  id: string;
  client_id: string;
  token: string;
  package_name: string | null;
  build_cents: number;
  monthly_cents: number;
  min_term_months: number;
  retainer_starts_on: string | null;
  public_origin: string;
  checkout: Partial<Record<CheckoutKind, { id: string }>>;
};
type ClientRow = { id: string; business_name: string; email: string | null; stripe_customer_id: string | null };

const DAY = 86_400_000;
const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const breakdown = (a: Amount) => `${euros(a.netCents)} + 21% IVA ${euros(a.ivaCents)}`;

/**
 * When the first retainer charge happens: the planned launch, at 09:00 UTC. Stripe needs at least
 * 48 hours' notice, so a launch closer than that moves to the third day. A launch already behind us
 * means the retainer starts now (null). Whole days, so a repeated click sends the same request.
 */
export function firstCharge(startsOn: string | null, now: number): number | null {
  if (!startsOn) return null;
  const planned = Date.parse(`${startsOn}T09:00:00Z`);
  if (!(planned > now)) return null;
  const earliest = Math.floor(now / DAY) * DAY + 3 * DAY + 9 * 3_600_000;
  return Math.floor((planned - now >= 2 * DAY + 3_600_000 ? planned : earliest) / 1000);
}

/** Checkout Session parameters. Amounts include IVA: what the client sees on the proposal is what is charged. */
export function sessionParams(kind: CheckoutKind, p: ProposalRow, customer: string, now: number): Record<string, unknown> {
  const metadata = { proposal_id: p.id, kind, ...(kind === "retainer" ? { min_term_months: String(p.min_term_months) } : {}) };
  const back = `${p.public_origin}/proposal/${p.token}`;
  const base = { customer, metadata, locale: "auto", success_url: `${back}?done=${kind}`, cancel_url: back };
  const price = (a: Amount, name: string) => ({ currency: "eur", unit_amount: a.totalCents, product_data: { name, description: breakdown(a) } });
  const pkg = p.package_name ?? "Website";

  if (kind === "retainer") {
    const trialEnd = firstCharge(p.retainer_starts_on, now);
    return {
      ...base,
      mode: "subscription",
      allowed_payment_method_types: ["sepa_debit"],
      line_items: [{ quantity: 1, price_data: { ...price(withIva(p.monthly_cents), `${pkg}: monthly retainer`), recurring: { interval: "month" } } }],
      subscription_data: { metadata, description: `${pkg}: monthly retainer`, ...(trialEnd ? { trial_end: trialEnd } : {}) },
    };
  }
  const amount = splitBuild(p.build_cents)[kind];
  const name = kind === "deposit" ? `${pkg} website: 50% deposit` : `${pkg} website: 50% balance at launch`;
  return {
    ...base,
    mode: "payment",
    adaptive_pricing: { enabled: false }, // always charged in euros
    line_items: [{ quantity: 1, price_data: price(amount, name) }],
    payment_intent_data: { metadata, description: name },
  };
}

export type CheckoutResult = { status: "open"; url: string } | { status: "done" } | { status: "unavailable" };

const PROPOSAL_COLUMNS = "id,client_id,token,package_name,build_cents,monthly_cents,min_term_months,retainer_starts_on,public_origin,checkout";

/**
 * The page where the client pays. One payable session per proposal and kind: an open one is
 * returned again, a completed one is reported as done, so nobody is charged twice.
 */
export async function openCheckout(db: Pick<Db, "select" | "update">, stripe: StripeApi, token: string, kind: CheckoutKind, now = Date.now()): Promise<CheckoutResult> {
  if (!/^[a-f0-9]{64}$/.test(token)) return { status: "unavailable" };
  const [p] = await db.select<ProposalRow>(`proposals?token=eq.${token}&status=eq.accepted&select=${PROPOSAL_COLUMNS}`);
  if (!p) return { status: "unavailable" };
  if ((kind === "retainer" ? p.monthly_cents : p.build_cents) <= 0) return { status: "unavailable" };

  // What has been booked so far, from Stripe or by hand.
  let failed = false;
  if (kind === "retainer") {
    const subs = await db.select<{ status: string }>(`subscriptions?proposal_id=eq.${p.id}&select=status`);
    if (subs.some((s) => !["canceled", "incomplete_expired"].includes(s.status))) return { status: "done" };
    failed = subs.length > 0;
  } else {
    const paid = await db.select<{ kind: string; amount_cents: number }>(`payments?proposal_id=eq.${p.id}&kind=in.(deposit,balance)&select=kind,amount_cents`);
    const total = (k: string) => paid.filter((x) => x.kind === k).reduce((n, x) => n + x.amount_cents, 0);
    if (total(kind) > 0) return { status: "done" };
    if (kind === "balance" && total("deposit") <= 0) return { status: "unavailable" };
    const alerts = await db.select<{ id: string }>(`alerts?dedupe_key=eq.payment_failed:proposal:${p.id}&resolved_at=is.null&select=id`);
    failed = alerts.length > 0 || paid.some((x) => x.kind === kind); // failed, or refunded in full
  }

  const previous = p.checkout[kind]?.id;
  if (previous) {
    const session = await stripe.checkout.sessions.retrieve(previous);
    if (session.status === "open" && session.url) return { status: "open", url: session.url };
    if (session.status === "complete" && !failed) return { status: "done" }; // paid; the webhook is on its way
  }

  // One request per minute, so a double click opens one page. Not longer: Stripe replays a failed
  // answer for the same key for a day, which would lock the client out after the cause is fixed.
  const minute = Math.floor(now / 60_000);
  const [client] = await db.select<ClientRow>(`clients?id=eq.${p.client_id}&select=id,business_name,email,stripe_customer_id`);
  let customer = client.stripe_customer_id;
  if (!customer) {
    const created = await stripe.customers.create(
      { name: client.business_name, ...(client.email ? { email: client.email } : {}), metadata: { client_id: client.id } },
      { idempotencyKey: `customer-${client.id}-${minute}` },
    );
    customer = created.id;
    await db.update("clients", client.id, { stripe_customer_id: customer });
  }

  const session = await stripe.checkout.sessions.create(sessionParams(kind, p, customer, now), { idempotencyKey: `${p.id}-${kind}-${previous ?? "first"}-${minute}` });
  await db.update("proposals", p.id, { checkout: { ...p.checkout, [kind]: { id: session.id } } });
  if (!session.url) throw new Error("Stripe returned no checkout page");
  return { status: "open", url: session.url };
}
