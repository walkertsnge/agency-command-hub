import Link from "next/link";
import { notFound } from "next/navigation";
import { BriefPanel, DesignNotes } from "@/components/sites/build-panels";
import { Checklist, type ChecklistItemView, type EvidenceDoc } from "@/components/sites/checklist";
import { AddSiteButton } from "@/components/sites/site-drawer";
import { TemplatePicker } from "@/components/sites/template-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { getClient, getDocuments, getIntake, listMembers } from "@/lib/clients/queries";
import { rankTemplates } from "@/lib/sites/library";
import { listTemplates } from "@/lib/sites/library-queries";
import { deploysOf, getChecklist, getClientSites, getProgress, getStageTitles } from "@/lib/sites/queries";

const linkCls = "inline-flex h-8 items-center rounded-xs border border-line-hi px-4 text-[14px] text-ink-dim hover:border-ink-dim hover:text-ink";

export default async function BuildPage({ params, searchParams }: PageProps<"/clients/[slug]/build">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const client = await getClient(slug);
  if (!client) notFound();
  const [allSites, templates, intake] = await Promise.all([getClientSites(client.id), listTemplates(), getIntake(client.id)]);
  const sites = allSites.filter((s) => s.kind === "production");
  const wanted = typeof query.site === "string" ? query.site : null;
  const site = sites.find((s) => s.id === wanted) ?? sites[0] ?? null;

  // Retired templates are not suggested, but the one already chosen stays visible.
  const offered = templates.filter((t) => t.active || t.id === site?.template_id);
  const intakeData = (intake?.data ?? {}) as Record<string, unknown>;
  const picker = (
    <TemplatePicker
      siteId={site?.id ?? null}
      chosenId={site?.template_id ?? null}
      ranked={rankTemplates(offered, { vertical: client.vertical, intake: intakeData })}
      hasIntake={Object.keys(intakeData).length > 0}
    />
  );

  if (!site) {
    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <EmptyState title="No production site yet" action={<AddSiteButton clientId={client.id} kind="production" label="Add production site" variant="primary" />}>
          Adding the production site creates its 39-step build checklist from the template.
        </EmptyState>
        {picker}
      </div>
    );
  }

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
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label">Build checklist</p>
            <p className="mt-2 text-[32px] text-ink">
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
        <div className="mb-6 h-2 w-full overflow-hidden rounded-xs bg-line" aria-hidden>
          <div className="h-full rounded-xs bg-signal transition-[width] duration-500" style={{ width: `${pct?.pct ?? 0}%` }} />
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
        {picker}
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
          {!site.repo_url && !previewUrl && !site.prod_url ? <p className="text-[14px] text-ink-dim">No repo, preview or production links yet. Add them on the Sites tab.</p> : null}
        </section>
        <BriefPanel siteId={site.id} brief={site.brief_md} generatedAt={site.brief_generated_at} />
        <DesignNotes siteId={site.id} decision={site.design_decision} notes={site.design_notes} />
      </aside>
    </div>
  );
}
