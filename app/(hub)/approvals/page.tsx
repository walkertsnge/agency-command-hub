import type { Metadata } from "next";
import { ApprovalLog, type ApprovalRow } from "@/components/approvals/approval-log";
import { PageHeader } from "@/components/ui/page-header";
import { approvalFields } from "@/lib/approvals";
import { listMembers } from "@/lib/clients/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Approvals" };

const LIMIT = 1000;
const when = new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Madrid" });

export default async function ApprovalsPage() {
  const supabase = await createClient();
  const [{ data, error }, members] = await Promise.all([
    supabase
      .from("approval_log")
      .select("id, action_type, proposed, approved, diff, proposed_by, approved_by, approved_at, result, clients(slug, business_name)")
      .order("approved_at", { ascending: false })
      .limit(LIMIT),
    listMembers(),
  ]);
  if (error) throw new Error("Could not load the approval log");
  const names = new Map(members.map((m) => [m.id, m.name]));
  const rows: ApprovalRow[] = data.map((r) => ({
    id: r.id,
    type: r.action_type,
    client: r.clients ? { slug: r.clients.slug, name: r.clients.business_name } : null,
    byAi: r.proposed_by === "ai",
    fields: approvalFields(r.proposed, r.approved),
    diff: r.diff,
    person: names.get(r.approved_by) ?? "Former member",
    at: r.approved_at,
    when: when.format(new Date(r.approved_at)),
    result: r.result,
  }));
  return (
    <>
      <PageHeader title="Approvals" description="Every consequential action: what was approved, by whom, and what came of it." />
      <ApprovalLog rows={rows} limited={rows.length === LIMIT} />
    </>
  );
}
