"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { requestOrigin } from "@/lib/origin";
import { cadence, CHANNEL_IDS, dateInDays, STAGE_IDS, slugify, VERTICAL_IDS } from "@/lib/pipeline";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

function refresh(slug?: string) {
  revalidatePath("/pipeline");
  revalidatePath("/clients");
  if (slug) revalidatePath(`/clients/${slug}`, "layout");
}

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((v) => (v ? v : null));
const phone = z
  .string()
  .trim()
  .max(32)
  .regex(/^[+\d][\d\s().-]*$/, "Use digits, spaces and an optional +")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v.replace(/[\s().-]/g, "") : null));

// ---------------------------------------------------------------------------
// Quick add
// ---------------------------------------------------------------------------
const quickAddSchema = z.object({
  business_name: text(120).min(2, "Enter the business name"),
  phone,
  vertical: z.enum(VERTICAL_IDS),
  town: optionalText(80),
  track: z.enum(["A", "B"]),
});
export type QuickAddInput = z.input<typeof quickAddSchema>;

export async function quickAddLead(input: QuickAddInput): Promise<ActionResult<{ id: string; slug: string }>> {
  const parsed = quickAddSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form");
  const { profile, supabase } = await session();
  const base = slugify(parsed.data.business_name);

  for (let attempt = 0; attempt < 6; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const { data, error } = await supabase.from("clients").insert({
      slug,
      business_name: parsed.data.business_name,
      phone: parsed.data.phone,
      whatsapp: parsed.data.phone,
      vertical: parsed.data.vertical,
      town: parsed.data.town,
      track: parsed.data.track,
      relationship_holder: profile.id,
      created_by: profile.id,
      next_action: parsed.data.track === "B" ? "Build the demo site" : "Walk in",
    }).select("id").single();
    if (!error) {
      refresh();
      return { ok: true, data: { id: data.id, slug } };
    }
    if (error.code !== "23505") return fail("Could not save the lead. Try again.");
  }
  return fail("A client with a similar name already exists.");
}

// ---------------------------------------------------------------------------
// Stage moves
// ---------------------------------------------------------------------------
const moveSchema = z
  .object({
    clientId: z.uuid(),
    to: z.enum(STAGE_IDS),
    packageId: z.uuid().optional(),
    depositStatus: z.enum(["none", "requested", "paid"]).optional(),
    mandateStatus: z.enum(["missing", "pending", "active", "failed", "revoked"]).optional(),
    parkedUntil: z.iso.date().optional(),
    lostReason: optionalText(300),
  })
  .superRefine((v, ctx) => {
    if (v.to === "won") {
      if (!v.packageId) ctx.addIssue({ code: "custom", message: "Choose the package", path: ["packageId"] });
      if (!v.depositStatus) ctx.addIssue({ code: "custom", message: "Set the deposit status", path: ["depositStatus"] });
      if (!v.mandateStatus) ctx.addIssue({ code: "custom", message: "Set the SEPA mandate status", path: ["mandateStatus"] });
    }
    if (v.to === "parked" && !v.parkedUntil) ctx.addIssue({ code: "custom", message: "Choose a revisit date", path: ["parkedUntil"] });
    if (v.to === "lost" && !v.lostReason) ctx.addIssue({ code: "custom", message: "Give a reason", path: ["lostReason"] });
  });
export type MoveInput = z.input<typeof moveSchema>;

export async function moveStage(input: MoveInput): Promise<ActionResult<{ stage: string }>> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the details");
  const v = parsed.data;
  const { supabase } = await session();

  const { data: current } = await supabase.from("clients").select("slug, stage, package_id").eq("id", v.clientId).maybeSingle();
  if (!current) return fail("Client not found");
  if (["building", "live"].includes(v.to) && !current.package_id && !v.packageId) {
    return fail("Move the client to Won with a package first.");
  }

  const patch: Database["public"]["Tables"]["clients"]["Update"] = { stage: v.to };
  if (v.packageId) patch.package_id = v.packageId;
  if (v.depositStatus) patch.deposit_status = v.depositStatus;
  if (v.mandateStatus) patch.mandate_status = v.mandateStatus;
  if (v.to === "parked") {
    patch.parked_until = v.parkedUntil;
    patch.next_action = "Revisit";
    patch.next_action_due = `${v.parkedUntil}T09:00:00Z`;
  }
  if (v.to === "lost") {
    patch.lost_reason = v.lostReason;
    patch.next_action = null;
    patch.next_action_due = null;
  }
  if (v.to === "contacted") {
    // WhatsApp with the demo link within 2 hours of the visit.
    patch.next_action = "WhatsApp the demo link";
    patch.next_action_due = new Date(Date.now() + 2 * 3_600_000).toISOString();
  }
  if (v.to === "won") {
    patch.next_action = v.mandateStatus === "active" ? "Send the intake link" : "Get the SEPA mandate signed";
    patch.next_action_due = new Date().toISOString();
  }

  const { error } = await supabase.from("clients").update(patch).eq("id", v.clientId);
  if (error) return fail(error.message.includes("won_needs_package") ? "Choose a package first." : "Could not move the client.");
  refresh(current.slug);
  return { ok: true, data: { stage: v.to } };
}

// ---------------------------------------------------------------------------
// Touches and notes
// ---------------------------------------------------------------------------
const touchSchema = z.object({ clientId: z.uuid(), channel: z.enum(CHANNEL_IDS), note: optionalText(500) });

export async function logTouch(input: z.input<typeof touchSchema>): Promise<ActionResult<{ touches: number; shouldPark: boolean }>> {
  const parsed = touchSchema.safeParse(input);
  if (!parsed.success) return fail("Check the touch details");
  const { profile, supabase } = await session();
  const { clientId, channel, note } = parsed.data;

  const { data: client } = await supabase.from("clients").select("slug, stage, stage_changed_at").eq("id", clientId).maybeSingle();
  if (!client) return fail("Client not found");

  const { error } = await supabase.from("touches").insert({ client_id: clientId, channel, note, by: profile.id });
  if (error) return fail("Could not log the touch.");

  let result = { touches: 0, shouldPark: false };
  if (client.stage === "contacted") {
    const { count } = await supabase
      .from("touches")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .gte("at", client.stage_changed_at);
    const c = cadence(client.stage_changed_at, count ?? 0);
    result = { touches: c.touches, shouldPark: c.shouldPark };
    await supabase
      .from("clients")
      .update(
        c.shouldPark
          ? { next_action: "Park this lead", next_action_due: new Date().toISOString() }
          : { next_action: `Follow-up touch ${c.touches + 1} of 3`, next_action_due: c.nextDue },
      )
      .eq("id", clientId);
  }
  refresh(client.slug);
  return { ok: true, data: result };
}

const noteSchema = z.object({ clientId: z.uuid(), text: text(2000).min(1) });

export async function addNote(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return fail("Write a note first");
  const { profile, supabase } = await session();
  const { data: client } = await supabase.from("clients").select("slug").eq("id", parsed.data.clientId).maybeSingle();
  if (!client) return fail("Client not found");
  const { error } = await supabase
    .from("activity")
    .insert({ client_id: parsed.data.clientId, kind: "note", payload: { text: parsed.data.text }, actor: profile.id });
  if (error) return fail("Could not save the note.");
  refresh(client.slug);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Client details and contacts
// ---------------------------------------------------------------------------
const detailsSchema = z.object({
  clientId: z.uuid(),
  business_name: text(120).min(2),
  vertical: z.enum(VERTICAL_IDS),
  town: optionalText(80),
  track: z.enum(["A", "B"]),
  phone,
  whatsapp: phone,
  email: z.email().max(254).optional().or(z.literal("")).transform((v) => v || null),
  website: z.url().max(300).optional().or(z.literal("")).transform((v) => v || null),
  relationship_holder: z.uuid().optional().or(z.literal("")).transform((v) => v || null),
  value_per_customer_note: optionalText(300),
  how_we_met: optionalText(300),
  referral_source: optionalText(200),
  next_action: optionalText(200),
  next_action_due: z.iso.date().optional().or(z.literal("")).transform((v) => (v ? `${v}T09:00:00Z` : null)),
  fiscal_name: optionalText(200),
  nif: optionalText(32),
  registered_address: optionalText(400),
});
export type DetailsInput = z.input<typeof detailsSchema>;

export async function updateDetails(input: DetailsInput): Promise<ActionResult> {
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return fail(`${parsed.error.issues[0]?.path.join(".")}: ${parsed.error.issues[0]?.message}`);
  const { clientId, ...patch } = parsed.data;
  const { supabase } = await session();
  const { data, error } = await supabase.from("clients").update(patch).eq("id", clientId).select("slug").maybeSingle();
  if (error || !data) return fail("Could not save the details.");
  refresh(data.slug);
  return { ok: true, data: undefined };
}

const contactSchema = z.object({
  clientId: z.uuid(),
  name: text(120).min(1, "Enter a name"),
  role: optionalText(80),
  email: z.email().max(254).optional().or(z.literal("")).transform((v) => v || null),
  phone,
  whatsapp: phone,
  preferred_channel: z.enum(CHANNEL_IDS).optional().or(z.literal("")).transform((v) => v || null),
  language: z.enum(["en", "es", "other"]),
});
export type ContactInput = z.input<typeof contactSchema>;

export async function addContact(input: ContactInput): Promise<ActionResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the contact");
  const { clientId, ...contact } = parsed.data;
  const { supabase } = await session();
  const { error } = await supabase.from("contacts").insert({ client_id: clientId, ...contact });
  if (error) return fail("Could not add the contact.");
  const { data } = await supabase.from("clients").select("slug").eq("id", clientId).maybeSingle();
  refresh(data?.slug);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Intake link
// ---------------------------------------------------------------------------
const INTAKE_DAYS = 30;

/**
 * Returns the open intake link for this client, creating one (valid 30 days) if needed. A new link starts a
 * blank form, so the quick copy buttons pass keepSubmitted: they never start one over answers already sent.
 */
export async function intakeLink(clientId: string, { keepSubmitted = false }: { keepSubmitted?: boolean } = {}): Promise<ActionResult<{ url: string; expiresAt: string; whatsapp: string | null; business: string }>> {
  if (!z.uuid().safeParse(clientId).success) return fail("Client not found");
  const { supabase } = await session();
  const { data: client } = await supabase.from("clients").select("business_name, whatsapp, phone, slug").eq("id", clientId).maybeSingle();
  if (!client) return fail("Client not found");

  const { data: open } = await supabase
    .from("intake_responses")
    .select("token, expires_at")
    .eq("client_id", clientId)
    .is("submitted_at", null)
    .gt("expires_at", new Date(Date.now() + 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = open?.token;
  let expiresAt = open?.expires_at;
  if (!token && keepSubmitted) {
    const { data: sent } = await supabase.from("intake_responses").select("id").eq("client_id", clientId).not("submitted_at", "is", null).limit(1).maybeSingle();
    if (sent) return fail("This client already sent their answers. Open their Intake tab to see them.");
  }
  if (!token) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    expiresAt = `${dateInDays(INTAKE_DAYS)}T23:59:59Z`;
    const { error } = await supabase.from("intake_responses").insert({ client_id: clientId, token, expires_at: expiresAt });
    if (error) return fail("Could not create the intake link.");
    refresh(client.slug);
  }
  return {
    ok: true,
    data: { url: `${await requestOrigin()}/intake/${token}`, expiresAt: expiresAt!, whatsapp: client.whatsapp ?? client.phone, business: client.business_name },
  };
}

/**
 * Owner only, and refused once there is money or a signed proposal (the database checks both and logs the removal).
 * No revalidatePath here: it would re-render the page of the client that is gone. The caller moves to /clients and refreshes.
 */
export async function deleteClient(clientId: string): Promise<ActionResult<{ filesLeft: boolean }>> {
  if (!z.uuid().safeParse(clientId).success) return fail("Client not found");
  const { profile, supabase } = await session();
  if (!can(profile.role, "delete_records")) return fail("Only the owner can delete a client.");
  // The rows that say where the files are go with the client, so read them first.
  const [assets, documents, intakes] = await Promise.all([
    supabase.from("assets").select("path").eq("client_id", clientId),
    supabase.from("documents").select("path").eq("client_id", clientId),
    supabase.from("intake_responses").select("token").eq("client_id", clientId),
  ]);
  if (assets.error || documents.error || intakes.error) return fail("Could not read this client's files, so nothing was deleted. Try again.");

  const { data, error } = await supabase.rpc("delete_client", { p_client: clientId });
  if (error) return fail("Could not delete the client. Nothing was removed.");
  if (data === "has_money") return fail("This client has payments, a subscription or an accepted proposal, so the record has to stay. Move them to Lost instead.");
  if (data !== "deleted") return fail("This client is already gone.");

  const files = supabase.storage.from("client-files");
  // The intake folder can also hold uploads the form never finished registering.
  const folders = await Promise.all(intakes.data.map(async ({ token }) => ({ token, ...(await files.list(`intake/${token}`, { limit: 1000 })) })));
  const paths = new Set([...assets.data, ...documents.data].map((f) => f.path));
  for (const f of folders) for (const o of f.data ?? []) paths.add(`intake/${f.token}/${o.name}`);
  const removed = paths.size ? await files.remove([...paths]) : null;
  return { ok: true, data: { filesLeft: folders.some((f) => f.error) || Boolean(removed?.error) } };
}
