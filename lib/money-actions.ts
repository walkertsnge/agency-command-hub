"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/clients/actions";
import { splitGross } from "@/lib/money";
import { requestOrigin } from "@/lib/origin";
import type { Stage } from "@/lib/pipeline";
import { PROPOSAL_DAYS, proposalSchema, type ProposalInput } from "@/lib/proposals/schema";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string) => ({ ok: false as const, error });
const done = { ok: true as const, data: undefined };

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

function refresh(slug?: string | null) {
  for (const path of ["/", "/revenue", "/pipeline", "/clients"]) revalidatePath(path);
  if (slug) revalidatePath(`/clients/${slug}`, "layout");
}

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------

/** Creates a draft, or saves changes to one. Sent proposals are locked by the database. */
export async function saveProposal(input: ProposalInput, id?: string): Promise<ActionResult<{ id: string }>> {
  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the proposal");
  if (id && !z.uuid().safeParse(id).success) return fail("Proposal not found");
  const v = parsed.data;
  const { profile, supabase } = await session();
  const [{ data: client }, { data: pkg }] = await Promise.all([
    supabase.from("clients").select("slug").eq("id", v.clientId).maybeSingle(),
    supabase.from("packages").select("id, name").eq("id", v.packageId).maybeSingle(),
  ]);
  if (!client || !pkg) return fail("Choose a client and a package");

  const terms = { package_id: pkg.id, package_name: pkg.name, line_items: v.items, scope: v.scope, min_term_months: v.minTermMonths, retainer_starts_on: v.retainerStartsOn };
  const query = id
    ? supabase.from("proposals").update(terms).eq("id", id).eq("client_id", v.clientId).eq("status", "draft")
    : supabase.from("proposals").insert({ ...terms, client_id: v.clientId, token: newToken(), created_by: profile.id });
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) return fail("Could not save the proposal. If it was already sent, make a new one.");
  refresh(client.slug);
  return { ok: true, data: { id: data.id } };
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}

const BEFORE_PROPOSAL: Stage[] = ["lead", "demo_built", "contacted", "sitdown_booked"];

/** Locks the terms, opens the public link for 14 days and moves the card to Proposal sent. Passing the link on stays a human click. */
export async function issueProposal(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("Proposal not found");
  const { supabase } = await session();
  const { data: p, error } = await supabase
    .from("proposals")
    .update({ status: "sent", sent_at: new Date().toISOString(), expires_at: new Date(Date.now() + PROPOSAL_DAYS * 86_400_000).toISOString(), public_origin: await requestOrigin() })
    .eq("id", id)
    .eq("status", "draft")
    .select("client_id, package_id, clients(slug, stage)")
    .maybeSingle();
  if (error || !p) return fail("Could not open the link. Reload the page and try again.");

  if (p.clients && BEFORE_PROPOSAL.includes(p.clients.stage)) {
    const followUp = { next_action: "Follow up on the proposal", next_action_due: new Date(Date.now() + 2 * 86_400_000).toISOString() };
    const moved = await supabase.from("clients").update({ stage: "proposal_sent", package_id: p.package_id, ...followUp }).eq("id", p.client_id);
    if (moved.error) {
      refresh(p.clients.slug);
      return fail("The link is open, but the card did not move. Move it to Proposal sent by hand.");
    }
  }
  refresh(p.clients?.slug);
  return done;
}

/** Closes a link that has not been accepted. */
export async function closeProposal(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("Proposal not found");
  const { supabase } = await session();
  const { data, error } = await supabase.from("proposals").update({ status: "expired" }).eq("id", id).in("status", ["sent", "viewed"]).select("clients(slug)").maybeSingle();
  if (error || !data) return fail("Could not close the link. It may already be accepted.");
  refresh(data.clients?.slug);
  return done;
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
const note = z
  .string()
  .trim()
  .max(300)
  .transform((v) => v || null);
const factura = z
  .string()
  .trim()
  .max(60)
  .transform((v) => v || null);

const paymentSchema = z.object({
  clientId: z.uuid(),
  kind: z.enum(["deposit", "balance", "retainer", "other"]),
  /** What arrived, IVA included. */
  grossCents: z.number().int().min(1, "Enter the amount received").max(100_000_000),
  refund: z.boolean(),
  paidOn: z.iso.date("Choose the date"),
  factura,
  notes: note,
});
export type PaymentInput = z.input<typeof paymentSchema>;

/** A bank transfer or cash payment. Stripe payments arrive on their own. */
export async function recordPayment(input: PaymentInput): Promise<ActionResult> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the payment");
  const v = parsed.data;
  if (Date.parse(v.paidOn) > Date.now()) return fail("The payment date is in the future");
  const { supabase } = await session();
  const { data: client } = await supabase.from("clients").select("slug").eq("id", v.clientId).maybeSingle();
  if (!client) return fail("Client not found");
  // Tied to the accepted proposal, so its page stops asking for a deposit paid by transfer.
  const { data: proposal } = await supabase.from("proposals").select("id").eq("client_id", v.clientId).eq("status", "accepted").order("accepted_at", { ascending: false }).limit(1).maybeSingle();

  const { netCents, ivaCents } = splitGross(v.grossCents);
  const sign = v.refund ? -1 : 1;
  const { error } = await supabase.from("payments").insert({
    client_id: v.clientId,
    source: "manual",
    kind: v.kind,
    amount_cents: sign * netCents,
    iva_cents: sign * ivaCents,
    paid_at: `${v.paidOn}T12:00:00Z`,
    factura_number: v.factura,
    notes: v.notes,
    proposal_id: proposal?.id ?? null,
  });
  if (error) return fail("Could not record the payment.");
  refresh(client.slug);
  return done;
}

/** The number of the legal invoice issued in Holded or Quipu. */
export async function setFactura(paymentId: string, value: string): Promise<ActionResult> {
  const parsed = factura.safeParse(value);
  if (!parsed.success || !z.uuid().safeParse(paymentId).success) return fail("Check the factura number");
  const { supabase } = await session();
  const { data, error } = await supabase.from("payments").update({ factura_number: parsed.data }).eq("id", paymentId).select("clients(slug)").maybeSingle();
  if (error || !data) return fail("Could not save the factura number.");
  refresh(data.clients?.slug);
  return done;
}

/** Owner only, manual payments only (the database checks both). */
export async function deletePayment(paymentId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(paymentId).success) return fail("Payment not found");
  const { profile, supabase } = await session();
  if (!can(profile.role, "delete_records")) return fail("Only the owner can delete a payment.");
  const { data, error } = await supabase.from("payments").delete().eq("id", paymentId).select("clients(slug)").maybeSingle();
  if (error || !data) return fail("Could not delete the payment.");
  refresh(data.clients?.slug);
  return done;
}

const transferSchema = z.object({ cents: z.number().int().min(1, "Enter the amount moved").max(100_000_000), movedOn: z.iso.date("Choose the date"), note });

/** Money moved to the tax reserve account. */
export async function recordTransfer(input: z.input<typeof transferSchema>): Promise<ActionResult> {
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the transfer");
  const { profile, supabase } = await session();
  const { error } = await supabase.from("reserve_transfers").insert({ amount_cents: parsed.data.cents, moved_at: parsed.data.movedOn, note: parsed.data.note, by: profile.id });
  if (error) return fail("Could not record the transfer.");
  refresh();
  return done;
}

/** Ties a customer that already exists in Stripe to this client. Payments Stripe reported earlier are booked at once. */
export async function linkStripeCustomer(clientId: string, customerId: string): Promise<ActionResult> {
  const id = z.string().trim().regex(/^cus_[A-Za-z0-9]{6,64}$/).safeParse(customerId);
  if (!id.success) return fail("A Stripe customer ID starts with cus_");
  if (!z.uuid().safeParse(clientId).success) return fail("Client not found");
  const { supabase } = await session();
  const { data, error } = await supabase.from("clients").update({ stripe_customer_id: id.data }).eq("id", clientId).select("slug").maybeSingle();
  if (error?.code === "23505") return fail("That customer is already linked to another client.");
  if (error || !data) return fail("Could not link the customer.");
  refresh(data.slug);
  return done;
}
