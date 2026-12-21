import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { deploysOf } from "./queries";

const SIGNED_SECONDS = 3600;

async function signed(paths: (string | null)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!wanted.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("library").createSignedUrls(wanted, SIGNED_SECONDS);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
}

export type LibraryBuild = {
  id: string;
  kind: "demo" | "production";
  phase: string;
  label: string | null;
  design_url: string | null;
  prod_url: string | null;
  /** Where to see it: the live address, else the latest deploy or preview. */
  site_url: string | null;
  tags: string[];
  template: { id: string; name: string } | null;
  client: { id: string; slug: string; business_name: string; vertical: string };
  worked_at: string;
  image: string | null;
};

/** Every build, newest change first, with its client, template and a signed preview picture. */
export const listLibrary = cache(async (): Promise<LibraryBuild[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sites")
    .select("id, kind, phase, label, design_url, prod_url, preview_url, deploys, tags, preview_path, worked_at, templates(id, name), clients(id, slug, business_name, vertical)")
    .order("worked_at", { ascending: false });
  const rows = data ?? [];
  const urls = await signed(rows.map((r) => r.preview_path));
  return rows
    .filter((r) => r.clients)
    .map((r) => {
      const { production, preview } = deploysOf(r);
      return {
        id: r.id,
        kind: r.kind,
        phase: r.phase,
        label: r.label,
        design_url: r.design_url,
        prod_url: r.prod_url,
        site_url: r.prod_url ?? production?.url ?? preview?.alias ?? preview?.url ?? r.preview_url,
        tags: r.tags ?? [],
        template: (r.templates as { id: string; name: string } | null) ?? null,
        client: r.clients as LibraryBuild["client"],
        worked_at: r.worked_at,
        image: r.preview_path ? (urls.get(r.preview_path) ?? null) : null,
      };
    });
});

export type TemplateView = {
  id: string;
  name: string;
  source: string;
  url: string | null;
  verticals: string[];
  styles: string[];
  pages: string[];
  notes: string | null;
  active: boolean;
  image: string | null;
  used: number;
};

/** Every template with a signed preview picture and how many builds use it. */
export const listTemplates = cache(async (): Promise<TemplateView[]> => {
  const supabase = await createClient();
  const [{ data }, { data: uses }] = await Promise.all([
    supabase.from("templates").select("id, name, source, url, verticals, styles, pages, notes, active, preview_path").order("active", { ascending: false }).order("name"),
    supabase.from("sites").select("template_id").not("template_id", "is", null),
  ]);
  const rows = data ?? [];
  const urls = await signed(rows.map((r) => r.preview_path));
  const count = new Map<string, number>();
  for (const u of uses ?? []) if (u.template_id) count.set(u.template_id, (count.get(u.template_id) ?? 0) + 1);
  return rows.map(({ preview_path, ...t }) => ({ ...t, image: preview_path ? (urls.get(preview_path) ?? null) : null, used: count.get(t.id) ?? 0 }));
});

/** Clients a new build can belong to, by name. */
export const listClientChoices = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("id, business_name").order("business_name");
  return data ?? [];
});
