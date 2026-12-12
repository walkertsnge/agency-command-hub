import type { Metadata } from "next";
import { requireMember } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage() {
  const profile = await requireMember();

  // Checked in server code here and again by RLS (integrations is owner-only in the database).
  if (!can(profile.role, "manage_integrations")) {
    return (
      <section data-testid="owner-only" className="max-w-xl border border-line bg-surface p-6">
        <h1 className="text-2xl">Owner only</h1>
        <p className="mt-2 text-ink-dim">Integrations, API keys and package prices are managed by the owner.</p>
      </section>
    );
  }

  const supabase = await createClient();
  const { data: integrations } = await supabase
    .from("integrations")
    .select("kind, status, last_sync_at, last_error")
    .order("kind");

  return (
    <>
      <h1 className="text-3xl">Integrations</h1>
      <table className="mt-8 w-full max-w-3xl border-collapse text-left">
        <thead>
          <tr className="border-b border-line text-[12px] text-ink-dim">
            <th className="py-2 font-normal">Service</th>
            <th className="py-2 font-normal">Status</th>
            <th className="py-2 font-normal">Last sync</th>
          </tr>
        </thead>
        <tbody>
          {(integrations ?? []).map((row) => (
            <tr key={row.kind} className="border-b border-line">
              <td className="py-2 capitalize">{row.kind}</td>
              <td className="tabular py-2 text-ink-dim">{row.status.replace("_", " ")}</td>
              <td className="tabular py-2 text-ink-faint">{row.last_sync_at ?? "Never"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
