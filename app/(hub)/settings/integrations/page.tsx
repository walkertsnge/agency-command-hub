import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Integrations" };

const statusTone: Record<string, Status> = { ok: "ok", error: "danger", needs_reauth: "warn", not_connected: "neutral" };

export default async function IntegrationsPage() {
  const profile = await requireMember();

  // Checked in server code here and again by RLS (integrations is owner-only in the database).
  if (!can(profile.role, "manage_integrations")) {
    return (
      <div data-testid="owner-only">
        <PageHeader title="Integrations" />
        <EmptyState title="Owner only">Integrations, API keys and package prices are managed by the owner.</EmptyState>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: integrations } = await supabase.from("integrations").select("kind, status, last_sync_at, last_error").order("kind");

  return (
    <>
      <PageHeader eyebrow="Settings" title="Integrations" description="Connection status and last sync for each service. Secrets live in Wrangler and Supabase secrets, never here." />
      <Table caption="Integrations" className="max-w-4xl">
        <THead>
          <Tr>
            <Th>Service</Th>
            <Th>Status</Th>
            <Th>Last sync</Th>
          </Tr>
        </THead>
        <TBody>
          {(integrations ?? []).length === 0 ? <TEmpty colSpan={3} /> : null}
          {(integrations ?? []).map((row) => (
            <Tr key={row.kind}>
              <Td className="capitalize">{row.kind}</Td>
              <Td>
                <StatusPill status={statusTone[row.status] ?? "neutral"}>{row.status.replace("_", " ")}</StatusPill>
              </Td>
              <Td className="tabular text-ink-dim">{row.last_sync_at ?? "Never"}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </>
  );
}
