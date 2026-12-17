"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import { completeness, intakeDataSchema } from "@/lib/intake/schema";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";
import { DOCUMENT_CATEGORY_IDS, PHOTO_TAGS } from "./constants";


async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

async function slugOf(supabase: Awaited<ReturnType<typeof createClient>>, clientId: string) {
  const { data } = await supabase.from("clients").select("slug").eq("id", clientId).maybeSingle();
  return data?.slug ?? null;
}

/** Staff uploads go under <client_id>/..., written by the browser with the user's session. */
const ownPath = (clientId: string) => z.string().max(300).refine((p) => p.startsWith(`${clientId}/`) && !p.includes(".."), "Bad path");

// ---------------------------------------------------------------------------
const docSchema = z.object({
  clientId: z.uuid(),
  path: z.string(),
  title: z.string().trim().min(1).max(200),
  category: z.enum(DOCUMENT_CATEGORY_IDS),
  size: z.number().int().nonnegative().max(104_857_600),
  mime: z.string().max(120).optional(),
});

export async function registerDocument(input: z.input<typeof docSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = docSchema.safeParse(input);
  if (!parsed.success || !ownPath(parsed.data.clientId).safeParse(parsed.data.path).success) return { ok: false, error: "Check the file details" };
  const { profile, supabase } = await session();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("documents")
    .insert({
      client_id: d.clientId,
      path: d.path,
      title: d.title,
      category: d.category,
      size_bytes: d.size,
      mime_type: d.mime ?? null,
      uploaded_by: profile.id,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Could not record the file." };
  revalidatePath(`/clients/${await slugOf(supabase, d.clientId)}`, "layout");
  return { ok: true, data: { id: data.id } };
}

/** A signed URL valid for 60 seconds: files are never public. */
export async function openFile(kind: "document" | "asset", id: string): Promise<ActionResult<{ url: string }>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "File not found" };
  const { supabase } = await session();
  const table = kind === "document" ? "documents" : "assets";
  const { data: row } = await supabase.from(table).select("path").eq("id", id).maybeSingle();
  if (!row) return { ok: false, error: "File not found" };
  const { data, error } = await supabase.storage.from("client-files").createSignedUrl(row.path, 60);
  if (error || !data) return { ok: false, error: "Could not open the file." };
  return { ok: true, data: { url: data.signedUrl } };
}

// ---------------------------------------------------------------------------
const assetSchema = z.object({
  clientId: z.uuid(),
  path: z.string(),
  kind: z.enum(["logo", "photo", "font", "other"]),
  originalName: z.string().max(200),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(8).optional(),
});

export async function registerAsset(input: z.input<typeof assetSchema>): Promise<ActionResult> {
  const parsed = assetSchema.safeParse(input);
  if (!parsed.success || !ownPath(parsed.data.clientId).safeParse(parsed.data.path).success) return { ok: false, error: "Check the file details" };
  const { profile, supabase } = await session();
  const a = parsed.data;
  const { error } = await supabase.from("assets").insert({
    client_id: a.clientId,
    path: a.path,
    kind: a.kind,
    uploaded_by: profile.id,
    meta: { source: "staff", original_name: a.originalName, width: a.width, height: a.height, colors: a.colors?.map((c) => c.toLowerCase()) },
  });
  if (error) return { ok: false, error: "Could not record the file." };
  revalidatePath(`/clients/${await slugOf(supabase, a.clientId)}`, "layout");
  return { ok: true, data: undefined };
}

const updateAssetSchema = z.object({
  id: z.uuid(),
  tags: z.array(z.enum(PHOTO_TAGS)).max(4).optional(),
  isRealAndApproved: z.boolean().optional(),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(8).optional(),
});

export async function updateAsset(input: z.input<typeof updateAssetSchema>): Promise<ActionResult> {
  const parsed = updateAssetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the asset details" };
  const { supabase } = await session();
  const v = parsed.data;
  const { data: current } = await supabase.from("assets").select("client_id, meta").eq("id", v.id).maybeSingle();
  if (!current) return { ok: false, error: "Asset not found" };
  const meta = { ...((current.meta as Record<string, unknown>) ?? {}), ...(v.colors ? { colors: v.colors.map((c) => c.toLowerCase()) } : {}) };
  const { error } = await supabase
    .from("assets")
    .update({
      ...(v.tags ? { tags: v.tags } : {}),
      ...(v.isRealAndApproved !== undefined ? { is_real_and_approved: v.isRealAndApproved } : {}),
      meta,
    })
    .eq("id", v.id);
  if (error) return { ok: false, error: "Could not update the asset." };
  revalidatePath(`/clients/${await slugOf(supabase, current.client_id)}`, "layout");
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------

/** Staff edits to the intake answers (from the interview, or corrections). */
export async function saveIntakeAnswers(clientId: string, raw: Record<string, unknown>): Promise<ActionResult<{ pct: number }>> {
  if (!z.uuid().safeParse(clientId).success) return { ok: false, error: "Client not found" };
  const data = intakeDataSchema.parse(raw);
  const { supabase } = await session();
  const { data: intake } = await supabase.from("intake_responses").select("id").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!intake) return { ok: false, error: "Create the intake link first." };
  const { data: assets } = await supabase.from("assets").select("kind").eq("client_id", clientId);
  const pct = completeness(data, {
    photos: (assets ?? []).filter((a) => a.kind === "photo").length,
    logos: (assets ?? []).filter((a) => a.kind === "logo").length,
  });
  const { error } = await supabase.from("intake_responses").update({ data, completed_pct: pct }).eq("id", intake.id);
  if (error) return { ok: false, error: "Could not save the answers." };
  revalidatePath(`/clients/${await slugOf(supabase, clientId)}`, "layout");
  return { ok: true, data: { pct } };
}
