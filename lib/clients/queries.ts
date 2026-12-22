import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Stage } from "@/lib/pipeline";

export type PipelineCard = {
  id: string;
  slug: string;
  business_name: string;
  vertical: string;
  town: string | null;
  track: "A" | "B";
  stage: Stage;
  stage_changed_at: string;
  created_at: string;
  next_action: string | null;
  next_action_due: string | null;
  parked_until: string | null;
  lost_reason: string | null;
  deposit_status: string;
  mandate_status: string;
  phone: string | null;
  whatsapp: string | null;
  package: { id: string; name: string; build_cents: number; monthly_cents: number } | null;
  holder: { id: string; name: string } | null;
  /** Touches logged since the client entered its current stage (used on Contacted). */
  touches: string[];
};

export const listMembers = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, role").order("role");
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email, role: p.role }));
});

export const listPackages = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("packages").select("id, key, name, build_cents, monthly_cents, min_term_months").eq("active", true).order("sort");
  return data ?? [];
});

/** Every client with what a pipeline card or table row needs. RLS limits this to team members. */
export const listPipeline = cache(async (): Promise<PipelineCard[]> => {
  const supabase = await createClient();
  const [{ data: clients }, members] = await Promise.all([
    supabase
      .from("clients")
      .select(
        "id, slug, business_name, vertical, town, track, stage, stage_changed_at, created_at, next_action, next_action_due, parked_until, lost_reason, deposit_status, mandate_status, phone, whatsapp, relationship_holder, packages(id, name, build_cents, monthly_cents)",
      )
      .order("stage_changed_at", { ascending: false }),
    listMembers(),
  ]);
  const rows = clients ?? [];
  const contacted = rows.filter((c) => c.stage === "contacted").map((c) => c.id);
  const { data: touches } = contacted.length
    ? await supabase.from("touches").select("client_id, at").in("client_id", contacted).order("at")
    : { data: [] as { client_id: string; at: string }[] };
  const byId = new Map(members.map((m) => [m.id, m]));

  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    business_name: c.business_name,
    vertical: c.vertical,
    town: c.town,
    track: c.track,
    stage: c.stage,
    stage_changed_at: c.stage_changed_at,
    created_at: c.created_at,
    next_action: c.next_action,
    next_action_due: c.next_action_due,
    parked_until: c.parked_until,
    lost_reason: c.lost_reason,
    deposit_status: c.deposit_status,
    mandate_status: c.mandate_status,
    phone: c.phone,
    whatsapp: c.whatsapp,
    package: c.packages ?? null,
    holder: c.relationship_holder ? { id: c.relationship_holder, name: byId.get(c.relationship_holder)?.name ?? "Unknown" } : null,
    touches: (touches ?? []).filter((t) => t.client_id === c.id && t.at >= c.stage_changed_at).map((t) => t.at),
  }));
});

/** One client with its package. Null when the slug does not exist (or RLS hides it). */
export const getClient = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clients")
    .select("*, packages(id, name, build_cents, monthly_cents, min_term_months)")
    .eq("slug", slug)
    .maybeSingle();
  return data;
});
export type ClientRow = NonNullable<Awaited<ReturnType<typeof getClient>>>;

export const getTimeline = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("activity").select("id, kind, payload, actor, at").eq("client_id", clientId).order("at", { ascending: false }).limit(100);
  return data ?? [];
});

export const getContacts = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("*").eq("client_id", clientId).order("is_primary", { ascending: false }).order("created_at");
  return data ?? [];
});

export type IntakeStatus = { submitted: boolean; pct: number };

/** The latest intake form of every client that has one, for the directory. */
export const listIntakeStatus = cache(async (): Promise<Record<string, IntakeStatus>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("intake_responses").select("client_id, submitted_at, completed_pct").order("created_at", { ascending: true });
  return Object.fromEntries((data ?? []).map((r) => [r.client_id, { submitted: !!r.submitted_at, pct: r.completed_pct }]));
});

export const getIntake = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("intake_responses")
    .select("id, token, data, completed_pct, submitted_at, expires_at, created_at, updated_at")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
});

const SIGNED_URL_SECONDS = 600;

/** Assets with short-lived signed URLs (10 minutes) for thumbnails. */
export const getAssets = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("assets").select("*").eq("client_id", clientId).order("uploaded_at", { ascending: false });
  const assets = data ?? [];
  if (assets.length === 0) return [];
  const { data: signed } = await supabase.storage.from("client-files").createSignedUrls(assets.map((a) => a.path), SIGNED_URL_SECONDS);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return assets.map((a) => ({ ...a, url: urls.get(a.path) ?? null }));
});

export const getDocuments = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select("*").eq("client_id", clientId).order("uploaded_at", { ascending: false });
  return data ?? [];
});
