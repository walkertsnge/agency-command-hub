"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { CHECKOUT_KINDS, type CheckoutKind } from "@/supabase/functions/_shared/stripe";
import { publicProposalSchema, type PublicProposal } from "./schema";

// Public actions for /proposal/[token]. Like the intake form: the token is the only credential,
// and every read or write goes through a token-checking database function.

const token = z.string().regex(/^[a-f0-9]{64}$/);
const name = z.string().trim().min(2).max(120);
type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const CLOSED = "This proposal is no longer open. Ask us for a new link.";
const FAILED = "That did not work. Check your connection and try again.";

export async function getPublicProposal(raw: string): Promise<PublicProposal | null> {
  const t = token.safeParse(raw);
  if (!t.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("proposal_get", { p_token: t.data });
  if (error) throw new Error("Could not load the proposal");
  return publicProposalSchema.safeParse(data).data ?? null;
}

export async function markViewed(raw: string): Promise<void> {
  const t = token.safeParse(raw);
  if (!t.success) return;
  const supabase = await createClient();
  await supabase.rpc("proposal_mark_viewed", { p_token: t.data });
}

export async function acceptProposal(raw: string, rawName: string): Promise<Result> {
  const t = token.safeParse(raw);
  const n = name.safeParse(rawName);
  if (!t.success) return { ok: false, error: CLOSED };
  if (!n.success) return { ok: false, error: "Write your full name to accept." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("proposal_accept", { p_token: t.data, p_name: n.data });
  if (error) return { ok: false, error: FAILED };
  return data ? { ok: true, data: undefined } : { ok: false, error: CLOSED };
}

export async function declineProposal(raw: string): Promise<Result> {
  const t = token.safeParse(raw);
  if (!t.success) return { ok: false, error: CLOSED };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("proposal_decline", { p_token: t.data });
  if (error) return { ok: false, error: FAILED };
  return data ? { ok: true, data: undefined } : { ok: false, error: CLOSED };
}

/** Opens Stripe's own page for the deposit, the balance or the direct debit. Card and bank details never touch the hub. */
export async function startCheckout(raw: string, kind: CheckoutKind): Promise<Result<{ url: string } | { done: true }>> {
  const t = token.safeParse(raw);
  if (!t.success || !CHECKOUT_KINDS.includes(kind)) return { ok: false, error: CLOSED };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>("stripe-checkout", { body: { token: t.data, kind } });
  if (error || !data) return { ok: false, error: "The payment page did not open. Try again in a minute, or message us." };
  if (data.status === "done") return { ok: true, data: { done: true } };
  if (data.status === "open" && data.url?.startsWith("https://")) return { ok: true, data: { url: data.url } };
  return { ok: false, error: data.status === "not_connected" ? "Online payment is not ready yet. We will send you the payment details." : CLOSED };
}
