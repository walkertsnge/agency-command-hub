"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/clients/actions";
import { VERTICALS } from "@/lib/pipeline";
import { createClient } from "@/lib/supabase/server";
import { PHASE_IDS, splitList, STYLE_IDS } from "./library";

const fail = (error: string) => ({ ok: false as const, error });

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

async function refresh(supabase: Awaited<ReturnType<typeof createClient>>, clientId?: string | null) {
  revalidatePath("/sites", "layout");
  if (!clientId) return;
  const { data } = await supabase.from("clients").select("slug").eq("id", clientId).maybeSingle();
  if (data) revalidatePath(`/clients/${data.slug}`, "layout");
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const url = text(500).refine((v) => v === null || /^https?:\/\/[^\s]+$/i.test(v), "Use a full address starting with https://");
const list = (max: number) =>
  z
    .string()
    .max(2000)
    .optional()
    .transform((v) => splitList(v, max));
const issue = (e: z.ZodError) => e.issues[0]?.message ?? "Check the details";

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------
const buildSchema = z.object({
  phase: z.enum(PHASE_IDS),
  label: text(80),
  design_url: url,
  prod_url: url,
  template_id: z.uuid().nullable().optional(),
  tags: list(12),
});
export type BuildInput = z.input<typeof buildSchema>;

const newBuildSchema = buildSchema.extend({ clientId: z.uuid({ error: "Choose the client" }), kind: z.enum(["demo", "production"]) });
export type NewBuildInput = z.input<typeof newBuildSchema>;

export async function createBuild(input: NewBuildInput): Promise<ActionResult<{ id: string }>> {
  const parsed = newBuildSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const { supabase } = await session();
  const { clientId, template_id, ...v } = parsed.data;
  const { data, error } = await supabase
    .from("sites")
    .insert({ client_id: clientId, ...v, template_id: template_id ?? null })
    .select("id")
    .single();
  if (error || !data) return fail("Could not add the build.");
  await refresh(supabase, clientId);
  return { ok: true, data: { id: data.id } };
}

export async function updateBuild(siteId: string, input: BuildInput): Promise<ActionResult> {
  const parsed = buildSchema.safeParse(input);
  if (!z.uuid().safeParse(siteId).success) return fail("Build not found");
  if (!parsed.success) return fail(issue(parsed.error));
  const { supabase } = await session();
  const { template_id, ...v } = parsed.data;
  const { data, error } = await supabase
    .from("sites")
    .update({ ...v, ...(template_id !== undefined ? { template_id } : {}) })
    .eq("id", siteId)
    .select("client_id")
    .maybeSingle();
  if (error || !data) return fail("Could not save the build.");
  await refresh(supabase, data.client_id);
  return { ok: true, data: undefined };
}

/** Records the template a build starts from (or none). */
export async function chooseTemplate(siteId: string, templateId: string | null): Promise<ActionResult> {
  if (!z.uuid().safeParse(siteId).success || (templateId !== null && !z.uuid().safeParse(templateId).success)) return fail("Not found");
  const { supabase } = await session();
  const { data, error } = await supabase.from("sites").update({ template_id: templateId }).eq("id", siteId).select("client_id").maybeSingle();
  if (error || !data) return fail("Could not save the template choice.");
  await refresh(supabase, data.client_id);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Preview pictures: uploaded from the browser to the private "library" bucket, then recorded here.
// ---------------------------------------------------------------------------
const picture = (folder: "builds" | "templates", id: string) => z.string().regex(new RegExp(`^${folder}/${id}/[a-z0-9-]+\\.(webp|png|jpe?g)$`), "Upload the picture again");

export async function setBuildPicture(siteId: string, path: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(siteId).success || !picture("builds", siteId).safeParse(path).success) return fail("Upload the picture again");
  const { supabase } = await session();
  const { data, error } = await supabase.from("sites").update({ preview_path: path }).eq("id", siteId).select("client_id").maybeSingle();
  if (error || !data) return fail("Could not save the picture.");
  await refresh(supabase, data.client_id);
  return { ok: true, data: undefined };
}

export async function setTemplatePicture(templateId: string, path: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(templateId).success || !picture("templates", templateId).safeParse(path).success) return fail("Upload the picture again");
  const { supabase } = await session();
  const { error, count } = await supabase.from("templates").update({ preview_path: path }, { count: "exact" }).eq("id", templateId);
  if (error || !count) return fail("Could not save the picture.");
  await refresh(supabase);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------
const VERTICAL_IDS = VERTICALS.map((v) => v.id) as [string, ...string[]];
const templateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name").max(120),
  source: z.enum(["framer", "figma", "webflow", "other"]),
  url,
  verticals: z.array(z.enum(VERTICAL_IDS)).max(VERTICAL_IDS.length),
  styles: z.array(z.enum(STYLE_IDS)).max(STYLE_IDS.length),
  pages: list(20),
  notes: text(2000),
});
export type TemplateInput = z.input<typeof templateSchema>;

export async function saveTemplate(id: string | null, input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  if (id !== null && !z.uuid().safeParse(id).success) return fail("Template not found");
  const { supabase } = await session();
  const q = id ? supabase.from("templates").update(parsed.data).eq("id", id) : supabase.from("templates").insert(parsed.data);
  const { data, error } = await q.select("id").maybeSingle();
  if (error || !data) return fail("Could not save the template.");
  await refresh(supabase);
  return { ok: true, data: { id: data.id } };
}

/** Retire a template (hidden from suggestions, kept on the builds that used it), or offer it again. */
export async function setTemplateActive(id: string, active: boolean): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return fail("Template not found");
  const { supabase } = await session();
  const { error, count } = await supabase.from("templates").update({ active }, { count: "exact" }).eq("id", id);
  if (error || !count) return fail("Could not update the template.");
  await refresh(supabase);
  return { ok: true, data: undefined };
}
