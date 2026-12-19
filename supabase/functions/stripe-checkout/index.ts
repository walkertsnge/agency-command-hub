// Creates (or returns) the Stripe Checkout page for an accepted proposal. Called by the hub's
// server when the client clicks; the proposal token is the credential.
import Stripe from "npm:stripe@23.4.0";
import { db } from "../_shared/job.ts";
import { CHECKOUT_KINDS, openCheckout, type CheckoutKind, type StripeApi } from "../_shared/stripe.ts";
import { jobEnv, stripeKey } from "../_shared/env.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const body = (await req.json().catch(() => null)) as { token?: unknown; kind?: unknown } | null;
  const kind = CHECKOUT_KINDS.find((k) => k === body?.kind) as CheckoutKind | undefined;
  if (typeof body?.token !== "string" || !kind) return Response.json({ status: "unavailable" }, { status: 400 });
  try {
    const key = stripeKey();
    if (!key) return Response.json({ status: "not_connected" });
    return Response.json(await openCheckout(db(jobEnv()), new Stripe(key) as unknown as StripeApi, body.token, kind));
  } catch (e) {
    console.error("stripe-checkout", (e as Error).message);
    return Response.json({ status: "failed" }, { status: 502 });
  }
});
