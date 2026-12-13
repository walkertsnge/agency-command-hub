"use server";

import { z } from "zod";
import { getProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { likePattern } from "./pattern";

export type SearchHit = { id: string; group: "Clients" | "Sites" | "Payments"; label: string; detail?: string; href: string };

const query = z.string().trim().min(2).max(64);


/** Palette search across clients, sites and payments (factura numbers). Runs as the user, so RLS applies. */
export async function searchHub(raw: string): Promise<SearchHit[]> {
  const parsed = query.safeParse(raw);
  if (!parsed.success) return [];
  if (!(await getProfile())) return [];

  const supabase = await createClient();
  const pattern = likePattern(parsed.data);

  const [clients, sites, payments] = await Promise.all([
    supabase.from("clients").select("id, slug, business_name, town, stage").or(`business_name.ilike.${pattern},town.ilike.${pattern}`).limit(6),
    supabase.from("sites").select("id, domain, prod_url, kind, clients(slug, business_name)").or(`domain.ilike.${pattern},prod_url.ilike.${pattern}`).limit(5),
    supabase.from("payments").select("id, factura_number, amount_cents, clients(business_name)").ilike("factura_number", pattern).limit(5),
  ]);

  const hits: SearchHit[] = [];
  for (const c of clients.data ?? []) {
    hits.push({ id: `client-${c.id}`, group: "Clients", label: c.business_name, detail: [c.town, c.stage.replace("_", " ")].filter(Boolean).join(" · "), href: `/clients/${c.slug}` });
  }
  for (const s of sites.data ?? []) {
    const client = s.clients as { slug: string; business_name: string } | null;
    hits.push({ id: `site-${s.id}`, group: "Sites", label: s.domain ?? s.prod_url ?? "Site", detail: [client?.business_name, s.kind].filter(Boolean).join(" · "), href: client ? `/clients/${client.slug}/sites` : "/sites" });
  }
  for (const p of payments.data ?? []) {
    const client = p.clients as { business_name: string } | null;
    hits.push({ id: `payment-${p.id}`, group: "Payments", label: `Factura ${p.factura_number}`, detail: client?.business_name, href: `/revenue?payment=${p.id}` });
  }
  return hits;
}
