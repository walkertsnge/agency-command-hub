"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { VERTICAL_LABEL, VERTICALS, type Vertical } from "@/lib/pipeline";
import { STYLES, styleLabel, TEMPLATE_SOURCES, type Style, type TemplateSource } from "@/lib/sites/library";
import { saveTemplate, setTemplateActive } from "@/lib/sites/library-actions";
import type { TemplateView } from "@/lib/sites/library-queries";
import { PictureButton, Preview } from "./picture";

const linkCls = "inline-flex h-8 items-center rounded-xs border border-line-hi px-4 text-[14px] text-ink-dim hover:border-ink-dim hover:text-ink";
const sourceLabel = (id: string) => TEMPLATE_SOURCES.find((s) => s.id === id)?.label ?? id;

export function Chips({ items, label }: { items: string[]; label: string }) {
  if (!items.length) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((t) => (
        <li key={t} className="rounded-pill border border-line px-2 text-[12px] leading-6 text-ink-dim">
          {t}
        </li>
      ))}
    </ul>
  );
}

/** The template catalogue: what each design suits, a picture, and the link to open it. */
export function TemplateLibrary({ templates }: { templates: TemplateView[] }) {
  const [query, setQuery] = useState("");
  const [vertical, setVertical] = useState("");
  const [style, setStyle] = useState("");
  const [retired, setRetired] = useState(false);
  const [editing, setEditing] = useState<TemplateView | "new" | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates
      .filter((t) => (retired ? !t.active : t.active))
      .filter((t) => !vertical || t.verticals.includes(vertical))
      .filter((t) => !style || t.styles.includes(style))
      .filter((t) => !q || [t.name, t.notes ?? "", ...t.pages].some((v) => v.toLowerCase().includes(q)));
  }, [templates, query, vertical, style, retired]);
  const retiredCount = templates.filter((t) => !t.active).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-prose text-[14px] text-ink-dim">
          Add each template once: its link, a screenshot and what it suits. The client&apos;s Build tab then suggests the best matches from their intake. For bought packs, check the
          licence allows client work first.
        </p>
        <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
          Add template
        </Button>
      </div>

      <div role="group" aria-label="Filters" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Search" type="search" placeholder="Name, page or note" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select label="Suits" value={vertical} onChange={(e) => setVertical(e.target.value)} options={[{ value: "", label: "All types" }, ...VERTICALS.map((v) => ({ value: v.id, label: v.label }))]} />
        <Select label="Style" value={style} onChange={(e) => setStyle(e.target.value)} options={[{ value: "", label: "Any style" }, ...STYLES.map((s) => ({ value: s.id, label: s.label }))]} />
        <Select
          label="Showing"
          value={retired ? "retired" : "active"}
          onChange={(e) => setRetired(e.target.value === "retired")}
          options={[
            { value: "active", label: "In use" },
            { value: "retired", label: `Retired (${retiredCount})` },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-hi px-6 py-8 text-[14px] text-ink-dim">
          <p className="text-[20px] text-ink">{templates.length === 0 ? "No templates yet" : "Nothing matches"}</p>
          <p className="mt-2 max-w-prose">
            {templates.length === 0
              ? "Add the designs you build from: a Framer or Figma link, a screenshot, the business types and styles it suits, and its pages."
              : "No template matches these filters."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="template-grid">
          {shown.map((t) => (
            <TemplateCard key={t.id} template={t} onEdit={() => setEditing(t)} />
          ))}
        </ul>
      )}

      {editing ? <TemplateDrawer template={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function TemplateCard({ template: t, onEdit }: { template: TemplateView; onEdit: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();

  function toggle() {
    start(async () => {
      const res = await setTemplateActive(t.id, !t.active);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title: t.active ? "Template retired" : "Template back in use", body: t.active ? "It is no longer suggested. Builds that used it keep it." : undefined });
      router.refresh();
    });
  }

  return (
    <li className={cn("panel true-on-hover flex flex-col gap-4 p-4", !t.active && "opacity-75")} data-testid="template-card">
      <Preview src={t.image} name={t.name} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[16px] text-ink">{t.name}</p>
          <p className="text-[12px] text-ink-dim">{`${sourceLabel(t.source)} · used by ${t.used} build${t.used === 1 ? "" : "s"}`}</p>
        </div>
      </div>
      <Chips label="Suits" items={t.verticals.map((v) => VERTICAL_LABEL[v as Vertical] ?? v)} />
      <Chips label="Style" items={t.styles.map(styleLabel)} />
      {t.pages.length ? <p className="text-[12px] text-ink-dim">{`Pages: ${t.pages.join(", ")}`}</p> : null}
      {t.notes ? <p className="line-clamp-3 text-[14px] text-ink-dim">{t.notes}</p> : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {t.url ? (
          <a href={t.url} target="_blank" rel="noreferrer" className={linkCls}>
            {`Open in ${sourceLabel(t.source)}`}
          </a>
        ) : null}
        <PictureButton target="templates" id={t.id} hasPicture={Boolean(t.image)} />
        <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${t.name}`}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={toggle} loading={pending}>
          {t.active ? "Retire" : "Use again"}
        </Button>
      </div>
    </li>
  );
}

function CheckGroup({ legend, name, options, selected }: { legend: string; name: string; options: { id: string; label: string }[]; selected: string[] }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="label mb-2">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-pill border border-line-hi px-4 text-[14px] text-ink-dim has-[:checked]:border-amber has-[:checked]:bg-amber-soft has-[:checked]:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-amber">
            <input type="checkbox" name={name} value={o.id} defaultChecked={selected.includes(o.id)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TemplateDrawer({ template, onClose }: { template: TemplateView | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "");
    const input = {
      name: get("name"),
      source: get("source") as TemplateSource,
      url: get("url"),
      verticals: fd.getAll("verticals").map(String),
      styles: fd.getAll("styles").map(String) as Style[],
      pages: get("pages"),
      notes: get("notes"),
    };
    setError(null);
    start(async () => {
      const res = await saveTemplate(template?.id ?? null, input);
      if (!res.ok) return setError(res.error);
      toast({ tone: "ok", title: template ? "Template saved" : "Template added", body: template ? undefined : "Add a screenshot from its card so it is easy to recognise." });
      onClose();
      router.refresh();
    });
  }

  return (
    <Drawer open onClose={onClose} title={template ? "Edit template" : "Add template"} description="What the design is and what it suits. Suggestions on the Build tab use these.">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Input label="Name" name="name" required maxLength={120} defaultValue={template?.name ?? ""} />
        <Select label="Made in" name="source" defaultValue={template?.source ?? "framer"} options={TEMPLATE_SOURCES.map((s) => ({ value: s.id, label: s.label }))} />
        <Input label="Link" name="url" type="url" maxLength={500} defaultValue={template?.url ?? ""} placeholder="https://framer.com/…" hint="Where to open or remix it." spellCheck={false} />
        <CheckGroup legend="Suits these businesses" name="verticals" options={VERTICALS.map((v) => ({ id: v.id, label: v.label }))} selected={template?.verticals ?? []} />
        <CheckGroup legend="Style" name="styles" options={STYLES.map((s) => ({ id: s.id, label: s.label }))} selected={template?.styles ?? []} />
        <Input label="Pages" name="pages" maxLength={800} defaultValue={template?.pages.join(", ") ?? ""} hint="Comma-separated, e.g. “Home, Menu, Gallery, Booking, Contact”." />
        <Textarea label="Notes" name="notes" maxLength={2000} rows={3} defaultValue={template?.notes ?? ""} hint="Anything worth knowing: fonts, licence terms, what to change first." />
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={pending}>
          {template ? "Save template" : "Add template"}
        </Button>
      </form>
    </Drawer>
  );
}
