"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import { assembleBrief } from "@/lib/build-brief";
import type { ActionResult } from "@/lib/clients/actions";
import { intakeDataSchema } from "@/lib/intake/schema";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string) => ({ ok: false as const, error });

async function session() {
  const profile = await getProfile();
  if (!profile) throw new Error("Not signed in");
  return { profile, supabase: await createClient() };
}

async function refreshClient(supabase: Awaited<ReturnType<typeof createClient>>, clientId: string) {
  const { data } = await supabase.from("clients").select("slug").eq("id", clientId).maybeSingle();
  if (data) revalidatePath(`/clients/${data.slug}`, "layout");
  revalidatePath("/sites", "layout");
}

const blankToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const url = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+$/i.test(v), "Use a full address starting with https://");
const domain = blankToNull(253).refine((v) => v === null || /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v), "Use a bare domain like solpools.es");
const projectName = blankToNull(58).refine((v) => v === null || /^[a-z0-9][a-z0-9-]*$/.test(v), "Pages project names are lowercase letters, digits and dashes");

const siteSchema = z.object({
  clientId: z.uuid(),
  kind: z.enum(["demo", "production"]),
  label: blankToNull(80),
  provider_project_id: projectName,
  production_branch: blankToNull(100),
  repo_url: url,
  prod_url: url,
  domain,
  uptime_monitor_id: blankToNull(40).refine((v) => v === null || /^\d+$/.test(v), "UptimeRobot monitor ids are digits"),
  analytics_site_tag: blankToNull(64).refine((v) => v === null || /^[a-f0-9]{16,64}$/i.test(v), "The Web Analytics site tag is a hex string"),
});
export type SiteInput = z.input<typeof siteSchema>;

function issue(e: z.ZodError) {
  const first = e.issues[0];
  return first ? first.message : "Check the details";
}

export async function createSite(input: SiteInput): Promise<ActionResult<{ id: string }>> {
  const parsed = siteSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const { supabase } = await session();
  const { clientId, ...v } = parsed.data;
  const { data, error } = await supabase
    .from("sites")
    .insert({ client_id: clientId, ...v, production_branch: v.production_branch ?? "main" })
    .select("id")
    .single();
  if (error || !data) return fail("Could not add the site.");
  await refreshClient(supabase, clientId);
  return { ok: true, data: { id: data.id } };
}

export async function updateSite(siteId: string, input: SiteInput): Promise<ActionResult> {
  const parsed = siteSchema.safeParse(input);
  if (!z.uuid().safeParse(siteId).success || !parsed.success) return fail(parsed.success ? "Site not found" : issue(parsed.error));
  const { supabase } = await session();
  const { clientId, ...v } = parsed.data;
  const { error } = await supabase.from("sites").update(v).eq("id", siteId).eq("client_id", clientId);
  if (error) return fail("Could not save the site.");
  await refreshClient(supabase, clientId);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------------
const tickSchema = z.object({
  itemId: z.uuid(),
  done: z.boolean(),
  evidenceDocumentId: z.uuid().nullable().optional(),
  evidenceUrl: url.optional(),
  assignee: z.uuid().nullable().optional(),
});

function checklistError(message: string) {
  if (message.includes("evidence_required")) return "Attach the evidence file first. This step needs proof on file.";
  if (message.includes("signoff_required")) return "Tick the written sign-off (stage 4) before the domain step.";
  if (message.includes("another client")) return "That file belongs to another client.";
  return "Could not update the checklist.";
}

export async function updateChecklistItem(input: z.input<typeof tickSchema>): Promise<ActionResult> {
  const parsed = tickSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const { supabase } = await session();
  const v = parsed.data;
  const patch: { done: boolean; evidence_document_id?: string | null; evidence_url?: string | null; assignee?: string | null } = { done: v.done };
  if (v.evidenceDocumentId !== undefined) patch.evidence_document_id = v.evidenceDocumentId;
  if (v.evidenceUrl !== undefined) patch.evidence_url = v.evidenceUrl;
  if (v.assignee !== undefined) patch.assignee = v.assignee;

  const { data, error } = await supabase.from("checklist_items").update(patch).eq("id", v.itemId).select("site_id").maybeSingle();
  if (error) return fail(checklistError(error.message));
  if (!data) return fail("Checklist item not found");
  const { data: site } = await supabase.from("sites").select("client_id").eq("id", data.site_id).maybeSingle();
  if (site) await refreshClient(supabase, site.client_id);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Build brief and design notes
// ---------------------------------------------------------------------------
export async function generateBrief(siteId: string): Promise<ActionResult<{ brief: string }>> {
  if (!z.uuid().safeParse(siteId).success) return fail("Site not found");
  const { supabase } = await session();
  const { data: site } = await supabase.from("sites").select("id, client_id, design_decision, templates(name, url)").eq("id", siteId).maybeSingle();
  if (!site) return fail("Site not found");
  const [{ data: client }, { data: intake }, { data: assets }] = await Promise.all([
    supabase.from("clients").select("business_name, vertical, town, phone, whatsapp, value_per_customer_note, packages(name)").eq("id", site.client_id).single(),
    supabase.from("intake_responses").select("data").eq("client_id", site.client_id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("assets").select("kind, tags, is_real_and_approved, meta").eq("client_id", site.client_id),
  ]);
  if (!client) return fail("Client not found");

  const photos = (assets ?? []).filter((a) => a.kind === "photo");
  const tags: Record<string, number> = {};
  for (const p of photos) for (const t of p.tags ?? []) tags[t] = (tags[t] ?? 0) + 1;
  const logoColors = [
    ...new Set(
      (assets ?? [])
        .filter((a) => a.kind === "logo")
        .flatMap((a) => ((a.meta as { colors?: unknown } | null)?.colors as string[] | undefined) ?? [])
        .filter((c) => /^#[0-9a-f]{6}$/i.test(c)),
    ),
  ].slice(0, 8);

  const brief = assembleBrief({
    business_name: client.business_name,
    vertical: client.vertical,
    town: client.town,
    phone: client.phone,
    whatsapp: client.whatsapp,
    value_per_customer_note: client.value_per_customer_note,
    package_name: (client.packages as { name: string } | null)?.name ?? null,
    intake: intakeDataSchema.parse(intake?.data ?? {}),
    photos: { total: photos.length, approved: photos.filter((p) => p.is_real_and_approved).length, tags },
    logo_colors: logoColors,
    design_decision: site.design_decision,
    template: (site.templates as { name: string; url: string | null } | null) ?? null,
  });

  const { error } = await supabase.from("sites").update({ brief_md: brief, brief_generated_at: new Date().toISOString() }).eq("id", siteId);
  if (error) return fail("Could not save the brief.");
  // The checklist step is "brief generated from the intake": generating it is the tick.
  await supabase.from("checklist_items").update({ done: true }).eq("site_id", siteId).eq("key", "build.brief").eq("done", false);
  await refreshClient(supabase, site.client_id);
  return { ok: true, data: { brief } };
}

const designSchema = z.object({ siteId: z.uuid(), decision: blankToNull(500), notes: blankToNull(4000) });

export async function saveDesignNotes(input: z.input<typeof designSchema>): Promise<ActionResult> {
  const parsed = designSchema.safeParse(input);
  if (!parsed.success) return fail(issue(parsed.error));
  const { supabase } = await session();
  const { data, error } = await supabase
    .from("sites")
    .update({ design_decision: parsed.data.decision, design_notes: parsed.data.notes })
    .eq("id", parsed.data.siteId)
    .select("client_id")
    .maybeSingle();
  if (error || !data) return fail("Could not save the design notes.");
  await refreshClient(supabase, data.client_id);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Monitor jobs on demand (PageSpeed now, refresh one site). Server-side only: the shared
// CRON_SECRET never reaches the browser.
// ---------------------------------------------------------------------------
const JOBS = { pagespeed: "monitor-pagespeed", deploys: "monitor-deploys", uptime: "monitor-uptime", daily: "monitor-daily" } as const;

export async function runSiteCheck(siteId: string, job: keyof typeof JOBS): Promise<ActionResult<{ summary: unknown }>> {
  if (!z.uuid().safeParse(siteId).success || !(job in JOBS)) return fail("Site not found");
  const { supabase } = await session();
  const { data: site } = await supabase.from("sites").select("client_id").eq("id", siteId).maybeSingle();
  if (!site) return fail("Site not found");

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return fail("Monitor jobs are not configured yet (CRON_SECRET). See docs/SETUP.md.");
  try {
    const res = await fetch(`${base}/functions/v1/${JOBS[job]}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: JSON.stringify({ site_id: siteId }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; summary?: unknown; error?: string } | null;
    if (!res.ok || !body?.ok) return fail(res.status === 404 ? "The monitor functions are not deployed yet." : (body?.error ?? `The check failed (HTTP ${res.status}).`));
    await refreshClient(supabase, site.client_id);
    return { ok: true, data: { summary: body.summary } };
  } catch {
    return fail("Could not reach the monitor functions.");
  }
}
