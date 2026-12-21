"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { StatusPill } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { VERTICAL_LABEL, VERTICALS, type Vertical } from "@/lib/pipeline";
import { ago } from "@/lib/sites/format";
import { PHASES, phaseOf, type Phase } from "@/lib/sites/library";
import { createBuild, updateBuild } from "@/lib/sites/library-actions";
import type { LibraryBuild } from "@/lib/sites/library-queries";
import { PictureButton, Preview } from "./picture";

type TemplateChoice = { id: string; name: string; active: boolean };
type ClientChoice = { id: string; business_name: string };

const linkCls = "inline-flex h-8 items-center rounded-xs border border-line-hi px-3 text-[13px] text-ink-dim hover:border-ink-dim hover:text-ink";
const chipCls = (on: boolean) =>
  cn(
    "inline-flex h-9 items-center gap-2 rounded-pill border px-3 text-[13px] transition-colors",
    on ? "border-amber bg-amber-soft text-ink" : "border-line-hi text-ink-dim hover:border-ink-dim hover:text-ink",
  );
const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

type View = "active" | Phase;
type Sort = "worked" | "client" | "phase";

/** Every build in one place: filter by phase, business type and template; search by name or tag. */
export function SitesLibrary({ builds, templates, clients, initialPhase }: { builds: LibraryBuild[]; templates: TemplateChoice[]; clients: ClientChoice[]; initialPhase: View }) {
  const [view, setView] = useState<View>(initialPhase);
  const [vertical, setVertical] = useState("");
  const [template, setTemplate] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("worked");
  const [editing, setEditing] = useState<LibraryBuild | "new" | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { active: 0 };
    for (const b of builds) {
      c[b.phase] = (c[b.phase] ?? 0) + 1;
      if (b.phase !== "archived") c.active++;
    }
    return c;
  }, [builds]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const order = PHASES.map((p) => p.id as string);
    return builds
      .filter((b) => (view === "active" ? b.phase !== "archived" : b.phase === view))
      .filter((b) => !vertical || b.client.vertical === vertical)
      .filter((b) => !template || (template === "none" ? !b.template : b.template?.id === template))
      .filter((b) => !q || [b.client.business_name, b.label ?? "", b.template?.name ?? "", ...b.tags].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) =>
        sort === "client"
          ? a.client.business_name.localeCompare(b.client.business_name)
          : sort === "phase"
            ? order.indexOf(a.phase) - order.indexOf(b.phase) || b.worked_at.localeCompare(a.worked_at)
            : b.worked_at.localeCompare(a.worked_at),
      );
  }, [builds, view, vertical, template, query, sort]);

  const filtered = Boolean(vertical || template || query.trim());

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Phase" className="flex flex-wrap gap-2">
          {(["active", ...PHASES.map((p) => p.id)] as View[]).map((id) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={chipCls(view === id)} title={id === "active" ? "Everything except archived" : phaseOf(id).hint}>
              {id === "active" ? "All active" : phaseOf(id).label}
              <span className="tabular text-[12px] text-ink-dim">{counts[id] ?? 0}</span>
            </button>
          ))}
        </div>
        <Button variant="primary" size="sm" onClick={() => setEditing("new")} disabled={clients.length === 0} title={clients.length === 0 ? "Add a client first" : undefined}>
          Add build
        </Button>
      </div>

      <div role="group" aria-label="Filters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Search" type="search" placeholder="Client, label, template or tag" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select label="Business type" value={vertical} onChange={(e) => setVertical(e.target.value)} options={[{ value: "", label: "All types" }, ...VERTICALS.map((v) => ({ value: v.id, label: v.label }))]} />
        <Select
          label="Template"
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          options={[{ value: "", label: "Any template" }, { value: "none", label: "No template" }, ...templates.map((t) => ({ value: t.id, label: t.name }))]}
        />
        <Select
          label="Sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          options={[
            { value: "worked", label: "Last worked on" },
            { value: "client", label: "Client A–Z" },
            { value: "phase", label: "Phase" },
          ]}
        />
      </div>

      <p className="text-[13px] text-ink-dim" aria-live="polite">
        {`${shown.length} of ${builds.length} build${builds.length === 1 ? "" : "s"}`}
      </p>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-hi px-6 py-8 text-[14px] text-ink-dim">
          <p className="text-lg text-ink">{builds.length === 0 ? "No builds yet" : "Nothing matches"}</p>
          <p className="mt-2 max-w-prose">
            {builds.length === 0
              ? "Add a build for a client: a design concept, a demo for a prospect or the site you are building them. It shows here from first mock-up to live."
              : filtered
                ? "No build matches these filters. Clear the search or pick another type or template."
                : `No builds in ${view === "active" ? "this view" : phaseOf(view).label.toLowerCase()} yet.`}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="library-grid">
          {shown.map((b) => (
            <BuildCard key={b.id} build={b} onEdit={() => setEditing(b)} />
          ))}
        </ul>
      )}

      {editing ? <BuildDrawer build={editing === "new" ? null : editing} templates={templates} clients={clients} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function BuildCard({ build: b, onEdit }: { build: LibraryBuild; onEdit: () => void }) {
  const phase = phaseOf(b.phase);
  const title = b.label ? `${b.client.business_name} · ${b.label}` : b.client.business_name;
  return (
    <li className="panel flex flex-col gap-3 p-3" data-testid="build-card">
      <Preview src={b.image} name={b.client.business_name} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/clients/${b.client.slug}`} className="block truncate text-[15px] text-ink hover:text-signal">
            {title}
          </Link>
          <p className="truncate text-[12px] text-ink-dim">
            {[VERTICAL_LABEL[b.client.vertical as Vertical] ?? b.client.vertical, b.kind === "production" ? "Client site" : "Demo"].join(" · ")}
          </p>
        </div>
        <StatusPill status={phase.tone}>{phase.label}</StatusPill>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
        <dt className="text-ink-dim">Template</dt>
        <dd className="truncate text-ink">{b.template?.name ?? <span className="text-ink-dim">None</span>}</dd>
        <dt className="text-ink-dim">Worked on</dt>
        <dd className="text-ink">{ago(b.worked_at)}</dd>
      </dl>
      {b.tags.length ? (
        <ul aria-label="Tags" className="flex flex-wrap gap-1">
          {b.tags.map((t) => (
            <li key={t} className="rounded-pill border border-line px-2 py-0.5 text-[11px] text-ink-dim">
              {t}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {b.design_url ? (
          <a href={b.design_url} target="_blank" rel="noreferrer" className={linkCls}>
            Design
          </a>
        ) : null}
        {b.site_url ? (
          <a href={b.site_url} target="_blank" rel="noreferrer" className={linkCls} title={host(b.site_url)}>
            {b.phase === "live" ? "Live site" : "Open site"}
          </a>
        ) : null}
        {b.kind === "production" ? (
          <Link href={`/clients/${b.client.slug}/build?site=${b.id}`} className={linkCls}>
            Build
          </Link>
        ) : null}
        <PictureButton target="builds" id={b.id} hasPicture={Boolean(b.image)} />
        <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${title}`}>
          Edit
        </Button>
      </div>
    </li>
  );
}

function BuildDrawer({ build, templates, clients, onClose }: { build: LibraryBuild | null; templates: TemplateChoice[]; clients: ClientChoice[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "");
    const common = {
      phase: get("phase") as Phase,
      label: get("label"),
      design_url: get("design_url"),
      prod_url: get("prod_url"),
      template_id: get("template_id") || null,
      tags: get("tags"),
    };
    setError(null);
    start(async () => {
      const res = build ? await updateBuild(build.id, common) : await createBuild({ ...common, clientId: get("clientId"), kind: get("kind") as "demo" | "production" });
      if (!res.ok) return setError(res.error);
      toast({
        tone: "ok",
        title: build ? "Build saved" : "Build added",
        body: !build && get("kind") === "production" ? "Its build checklist is ready on the client's Build tab." : undefined,
      });
      onClose();
      router.refresh();
    });
  }

  const offered = templates.filter((t) => t.active || t.id === build?.template?.id);

  return (
    <Drawer open onClose={onClose} title={build ? "Edit build" : "Add build"} description={build ? build.client.business_name : "A design, demo or client site. Deploy details go on the client's Sites tab."}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {build ? null : (
          <>
            <Select label="Client" name="clientId" defaultValue="" placeholder="Choose the client" options={clients.map((c) => ({ value: c.id, label: c.business_name }))} required />
            <Select
              label="Kind"
              name="kind"
              defaultValue="demo"
              options={[
                { value: "demo", label: "Demo or design (for a prospect)" },
                { value: "production", label: "Client site (gets the build checklist)" },
              ]}
            />
          </>
        )}
        <Select label="Phase" name="phase" defaultValue={build?.phase ?? "design"} options={PHASES.map((p) => ({ value: p.id, label: `${p.label}: ${p.hint}` }))} hint="Archived builds stay in the library but are no longer monitored." />
        <Input label="Label" name="label" maxLength={80} defaultValue={build?.label ?? ""} hint="Optional, e.g. “Concept A” or “Demo v2”." />
        <Input label="Design file" name="design_url" type="url" maxLength={500} defaultValue={build?.design_url ?? ""} placeholder="https://framer.com/projects/…" hint="The Framer or Figma link for this build." spellCheck={false} />
        <Input label="Live URL" name="prod_url" type="url" maxLength={500} defaultValue={build?.prod_url ?? ""} placeholder="https://" hint="Optional. Filled from the latest deploy when the site is linked to Cloudflare Pages." spellCheck={false} />
        <Select
          label="Template"
          name="template_id"
          defaultValue={build?.template?.id ?? ""}
          options={[{ value: "", label: offered.length ? "None" : "None (no templates yet)" }, ...offered.map((t) => ({ value: t.id, label: t.active ? t.name : `${t.name} (retired)` }))]}
        />
        <Input label="Tags" name="tags" maxLength={500} defaultValue={build?.tags.join(", ") ?? ""} hint="Comma-separated, e.g. “dark, booking, bilingual”. Used by the search." />
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {build ? "Save build" : "Add build"}
        </Button>
      </form>
    </Drawer>
  );
}
