// Deno-only: reads the function's environment. Secrets go in with `supabase secrets set`.
import type { CloudflareConfig } from "./cloudflare.ts";
import type { JobEnv } from "./job.ts";
import { checkKey } from "./stripe.ts";

function serviceKey() {
  // New-style secret keys first (SUPABASE_SECRET_KEYS is a JSON map), then the legacy variable.
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>;
    if (keys.default) return keys.default;
  } catch {
    // ignore
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

export function jobEnv(): JobEnv {
  return { supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "", serviceKey: serviceKey(), cronSecret: Deno.env.get("CRON_SECRET") ?? "" };
}

export function cloudflareConfig(): CloudflareConfig | null {
  const token = Deno.env.get("CLOUDFLARE_API_TOKEN");
  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  return token && accountId ? { token, accountId } : null;
}

export const allowLiveStripe = () => Deno.env.get("STRIPE_ALLOW_LIVE") === "true";

/** The Stripe key, or null when not connected. Throws on a live key while live mode is off. */
export const stripeKey = () => checkKey(Deno.env.get("STRIPE_SECRET_KEY"), allowLiveStripe());
