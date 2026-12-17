import "server-only";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type SiteRow = Database["public"]["Tables"]["sites"]["Row"];
export type ChecklistItem = Database["public"]["Tables"]["checklist_items"]["Row"];
export type DeployInfo = {
  id: string;
  url: string;
  status: string;
  stage: string | null;
  created_on: string;
  branch: string | null;
  commit_hash: string | null;
  commit_message: string | null;
  alias: string | null;
};

export function deploysOf(site: Pick<SiteRow, "deploys">) {
  const d = (site.deploys ?? {}) as { production?: DeployInfo; preview?: DeployInfo };
  return { production: d.production ?? null, preview: d.preview ?? null };
}

export function monitorErrorsOf(site: Pick<SiteRow, "monitor_errors">) {
  return (site.monitor_errors ?? {}) as Record<string, { error: string; at: string }>;
}

export const getClientSites = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("sites").select("*").eq("client_id", clientId).order("kind", { ascending: false }).order("created_at");
  return data ?? [];
});

/** Every site with its client, for /sites. */
export const listAllSites = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sites")
    .select("*, clients(id, slug, business_name)")
    .order("kind", { ascending: false })
    .order("created_at");
  return data ?? [];
});

export const getChecklist = cache(async (siteId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("checklist_items").select("*").eq("site_id", siteId).order("sort");
  return data ?? [];
});

/** Progress % per site, and the client's roll-up (its production sites, else all). */
export const getProgress = cache(async (clientId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("site_progress").select("site_id, pct, done, total").eq("client_id", clientId);
  return data ?? [];
});

/** The latest job run per monitor job, for the /sites footer. */
export const lastJobRuns = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("job_runs").select("job, started_at, finished_at, ok, detail").order("started_at", { ascending: false }).limit(40);
  const latest = new Map<string, NonNullable<typeof data>[number]>();
  for (const r of data ?? []) if (!latest.has(r.job)) latest.set(r.job, r);
  return [...latest.values()];
});

/** Stage titles from the active checklist template (stage_no → title). */
export const getStageTitles = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("checklist_templates").select("items").eq("active", true).maybeSingle();
  const stages = (Array.isArray(data?.items) ? data.items : []) as { stage_no?: number; title?: string; group?: string }[];
  return Object.fromEntries(stages.filter((s) => typeof s.stage_no === "number").map((s) => [s.stage_no!, { title: s.title ?? `Stage ${s.stage_no}`, group: s.group ?? "" }])) as Record<
    number,
    { title: string; group: string }
  >;
});

/** The client's build progress: done/total across its production sites. */
export function rollUp(rows: { done: number | null; total: number | null }[]) {
  const total = rows.reduce((n, r) => n + (r.total ?? 0), 0);
  const done = rows.reduce((n, r) => n + (r.done ?? 0), 0);
  return total ? Math.round((done / total) * 100) : null;
}
