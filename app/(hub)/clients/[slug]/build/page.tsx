import Link from "next/link";
import { notFound } from "next/navigation";
import { BriefPanel, DesignNotes } from "@/components/sites/build-panels";
import { Checklist, type ChecklistItemView, type EvidenceDoc } from "@/components/sites/checklist";
import { AddSiteButton } from "@/components/sites/site-drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { getClient, getDocuments, listMembers } from "@/lib/clients/queries";
import { deploysOf, getChecklist, getClientSites, getProgress, getStageTitles } from "@/lib/sites/queries";

const linkCls = "inline-flex h-8 items-center rounded-xs border border-line-hi px-3 text-[13px] text-ink-dim hover:border-ink-dim hover:text-ink";

export default async function BuildPage({ params, searchParams }: PageProps<"/clients/[slug]/build">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const client = await getClient(slug);
  if (!client) notFound();
  const sites = (await getClientSites(client.id)).filter((s) => s.kind === "production");

  if (sites.length === 0) {
    return (
      <EmptyState title="No production site yet" action={<AddSiteButton clientId={client.id} kind="production" label="Add production site" variant="primary" />}>
        Adding the production site creates its 39-step build checklist from the template.
      </EmptyState>
    );
  }

  const wanted = typeof query.site === "string" ? query.site : null;
  const site = sites.find((s) => s.id === wanted) ?? sites[0];
  const [items, stages, documents, members, progress] = await Promise.all([
    getChecklist(site.id),
    getStageTitles(),
    getDocuments(client.id),
    listMembers(),
    getProgress(client.id),
  ]);
  const pct = progress.find((p) => p.site_id === site.id);
  const { preview } = deploysOf(site);
  const previewUrl = preview?.alias ?? preview?.url ?? site.preview_url;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
      <div className="min-w-0">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label">Build checklist</p>
            <p className="mt-1 text-[28px] text-ink">
              <span className="tabular" data-testid="build-progress">
                {pct?.pct ?? 0}%
              </span>
              <span className="tabular ml-2 text-[14px] text-ink-dim">{`${pct?.done ?? 0} of ${pct?.total ?? 0} steps`}</span>
            </p>
          </div>
          {sites.length > 1 ? (
            <nav aria-label="Production sites" className="flex flex-wrap gap-2">
              {sites.map((s) => (
                <Link key={s.id} href={`?site=${s.id}`} aria-current={s.id === site.id ? "page" : undefined} className={`${linkCls} aria-[current=page]:border-signal aria-[current=page]:text-ink`}>
                  {s.label ?? s.domain ?? s.provider_project_id ?? "Site"}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
        <div className="mb-5 h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full bg-signal transition-[width] duration-500" style={{ width: `${pct?.pct ?? 0}%` }} />
        </div>
        {items.length ? (
          <Checklist
            clientId={client.id}
            items={items as ChecklistItemView[]}
            stages={stages}
            documents={documents.map((d) => ({ id: d.id, title: d.title, category: d.category }) as EvidenceDoc)}
            members={members.map((m) => ({ id: m.id, name: m.name }))}
          />
        ) : (
          <EmptyState title="No checklist items">This site has no checklist. The template may have been empty when it was created.</EmptyState>
        )}
      </div>

      <aside className="flex min-w-0 flex-col gap-6">
        <section aria-label="Links" className="flex flex-wrap gap-2">
          {site.repo_url ? (
            <a href={site.repo_url} target="_blank" rel="noreferrer" className={linkCls}>
              Repo
            </a>
          ) : null}
          {previewUrl ? (
            <a href={previewUrl} target="_blank" rel="noreferrer" className={linkCls}>
              Preview
            </a>
          ) : null}
          {site.prod_url ? (
            <a href={site.prod_url} target="_blank" rel="noreferrer" className={linkCls}>
              Production
            </a>
          ) : null}
          {!site.repo_url && !previewUrl && !site.prod_url ? <p className="text-[13px] text-ink-dim">No repo, preview or production links yet. Add them on the Sites tab.</p> : null}
        </section>
        <BriefPanel siteId={site.id} brief={site.brief_md} generatedAt={site.brief_generated_at} />
        <DesignNotes siteId={site.id} decision={site.design_decision} notes={site.design_notes} />
      </aside>
    </div>
  );
}
