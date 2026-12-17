import { notFound } from "next/navigation";
import { ClientHeader } from "@/components/clients/client-header";
import { TabNav } from "@/components/ui/tabs";
import { getClient, listMembers, listPackages } from "@/lib/clients/queries";
import { getClientSites, getProgress, rollUp } from "@/lib/sites/queries";

export default async function ClientLayout({ children, params }: LayoutProps<"/clients/[slug]">) {
  const { slug } = await params;
  const [client, members, packages] = await Promise.all([getClient(slug), listMembers(), listPackages()]);
  if (!client) notFound();
  const holder = members.find((m) => m.id === client.relationship_holder)?.name ?? null;
  const [sites, progress] = await Promise.all([getClientSites(client.id), getProgress(client.id)]);
  const live = sites.find((s) => s.kind === "production" && s.prod_url) ?? null;
  const withRepo = sites.find((s) => s.kind === "production" && s.repo_url) ?? sites.find((s) => s.repo_url) ?? null;
  const build = { pct: rollUp(progress), liveUrl: live?.prod_url ?? null, repoUrl: withRepo?.repo_url ?? null };
  const base = `/clients/${slug}`;

  return (
    <>
      <ClientHeader client={client} holder={holder} packages={packages} build={build} />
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
