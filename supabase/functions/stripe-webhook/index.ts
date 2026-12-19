// Stripe webhook: verify the signature, store the raw event once, answer 200, then process it.
import Stripe from "npm:stripe@23.4.0";
import { db } from "../_shared/job.ts";
import { handleWebhook, type StripeEvent } from "../_shared/stripe.ts";
import { allowLiveStripe, jobEnv } from "../_shared/env.ts";

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

// Verifying needs the signing secret only, so this client never gets the API key.
const verifier = new Stripe("sk_test_signature_checks_only");
const webCrypto = Stripe.createSubtleCryptoProvider();

Deno.serve((req) => {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("STRIPE_WEBHOOK_SECRET is not set", { status: 503 });
  return handleWebhook(req, {
    db: db(jobEnv()),
    verify: async (body, signature) => (await verifier.webhooks.constructEventAsync(body, signature, secret, undefined, webCrypto)) as unknown as StripeEvent,
    defer: (work) => EdgeRuntime.waitUntil(work),
    allowLive: allowLiveStripe(),
  });
});
