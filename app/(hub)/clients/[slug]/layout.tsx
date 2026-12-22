import { notFound } from "next/navigation";
import { ClientHeader } from "@/components/clients/client-header";
import { TabNav } from "@/components/ui/tabs";
import { can } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { getClient, listMembers, listPackages } from "@/lib/clients/queries";
import { MRR_STATUSES } from "@/lib/money-view";
import { getClientSites, getProgress, rollUp } from "@/lib/sites/queries";
import { createClient } from "@/lib/supabase/server";

export default async function ClientLayout({ children, params }: LayoutProps<"/clients/[slug]">) {
  const { slug } = await params;
  const [client, members, packages, profile] = await Promise.all([getClient(slug), listMembers(), listPackages(), getProfile()]);
  if (!client) notFound();
  const holder = members.find((m) => m.id === client.relationship_holder)?.name ?? null;
  const supabase = await createClient();
  const [sites, progress, subs] = await Promise.all([
    getClientSites(client.id),
    getProgress(client.id),
    supabase.from("subscriptions").select("monthly_cents, status").eq("client_id", client.id),
  ]);
  const mrrCents = subs.data?.length ? subs.data.filter((s) => MRR_STATUSES.includes(s.status)).reduce((n, s) => n + s.monthly_cents, 0) : null;
  const live = sites.find((s) => s.kind === "production" && s.prod_url) ?? null;
  const withRepo = sites.find((s) => s.kind === "production" && s.repo_url) ?? sites.find((s) => s.repo_url) ?? null;
  const build = { pct: rollUp(progress), liveUrl: live?.prod_url ?? null, repoUrl: withRepo?.repo_url ?? null };
  const base = `/clients/${slug}`;

  return (
    <>
      <ClientHeader client={client} holder={holder} packages={packages} build={build} mrrCents={mrrCents} canDelete={can(profile?.role, "delete_records")} />
      <div className="mb-6">
        <TabNav
          label="Client workspace"
          items={[
            { href: base, label: "Overview", exact: true },
            { href: `${base}/intake`, label: "Intake" },
            { href: `${base}/brand`, label: "Brand & assets" },
            { href: `${base}/documents`, label: "Documents & evidence" },
            { href: `${base}/build`, label: "Build" },
            { href: `${base}/sites`, label: "Sites" },
            { href: `${base}/retainer`, label: "Retainer" },
            { href: `${base}/money`, label: "Money" },
          ]}
        />
      </div>
      {children}
    </>
  );
}
