import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteCards } from "@/components/sites/site-cards";
import { AddSiteButton } from "@/components/sites/site-drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { getClient } from "@/lib/clients/queries";
import { getClientSites } from "@/lib/sites/queries";
import { toCardView } from "@/lib/sites/view";

export default async function SitesTab({ params }: PageProps<"/clients/[slug]/sites">) {
  const { slug } = await params;
  const client = await getClient(slug);
  if (!client) notFound();
  const sites = await getClientSites(client.id);

  if (sites.length === 0) {
    return (
      <EmptyState
        title="No sites yet"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <AddSiteButton clientId={client.id} kind="production" label="Add production site" variant="primary" />
            <AddSiteButton clientId={client.id} kind="demo" label="Add demo site" />
          </div>
        }
      >
        Link the Cloudflare Pages project and the monitor fills in deploys, uptime, SSL, domain expiry and PageSpeed.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] text-ink-dim">{`${sites.length} site${sites.length === 1 ? "" : "s"}. Uptime every 5 minutes, deploys every 10, SSL, domains and analytics daily, PageSpeed weekly.`}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/sites" className="inline-flex h-8 items-center rounded-xs border border-line-hi px-4 text-[14px] text-ink-dim hover:border-ink-dim hover:text-ink">
            Phase and picture in the library
          </Link>
          <AddSiteButton clientId={client.id} />
        </div>
      </div>
      <SiteCards clientId={client.id} sites={sites.map(toCardView)} />
    </div>
  );
}
