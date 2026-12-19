// Daily (pg_cron): stores and processes any Stripe event of the last three days the webhook missed.
import Stripe from "npm:stripe@23.4.0";
import { runJob } from "../_shared/job.ts";
import { catchUp, EVENT_TYPES, type StripeEvent } from "../_shared/stripe.ts";
import { jobEnv, stripeKey } from "../_shared/env.ts";

Deno.serve((req) =>
  runJob(req, jobEnv(), "stripe-reconcile", async ({ db }) => {
    const key = stripeKey();
    if (!key) return { skipped: "STRIPE_SECRET_KEY is not set" };
    const since = Math.floor(Date.now() / 1000) - 3 * 86_400;
    const events = new Stripe(key).events.list({ types: [...EVENT_TYPES], created: { gte: since }, limit: 100 });
    return await catchUp(db, events as unknown as AsyncIterable<StripeEvent>);
  }),
);
