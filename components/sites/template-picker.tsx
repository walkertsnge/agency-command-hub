"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { VERTICAL_LABEL, type Vertical } from "@/lib/pipeline";
import { styleLabel } from "@/lib/sites/library";
import { chooseTemplate } from "@/lib/sites/library-actions";
import type { TemplateView } from "@/lib/sites/library-queries";
import { Preview } from "./picture";
import { Chips } from "./templates";

export type RankedTemplate = { template: TemplateView; score: number; reasons: string[] };

const linkCls = "inline-flex h-8 items-center rounded-xs border border-line-hi px-4 text-[14px] text-ink-dim hover:border-ink-dim hover:text-ink";
const SHOWN = 3;

/**
 * Suggests templates for this client from their business type and intake answers, best first, and
 * records the one chosen on the build. Suggestions are a guide: every template can be picked.
 */
export function TemplatePicker({ siteId, chosenId, ranked, hasIntake }: { siteId: string | null; chosenId: string | null; ranked: RankedTemplate[]; hasIntake: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [all, setAll] = useState(false);
  const chosen = ranked.find((r) => r.template.id === chosenId) ?? null;
  const others = ranked.filter((r) => r.template.id !== chosenId);
  const list = all ? others : others.slice(0, SHOWN);

  function pick(id: string | null, name?: string) {
    if (!siteId) return;
    start(async () => {
      const res = await chooseTemplate(siteId, id);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title: id ? `Template chosen: ${name}` : "Template choice cleared" });
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="tpl-h" className="rounded-xs border border-line p-4" data-testid="template-picker">
      <div className="mb-4">
        <h2 id="tpl-h" className="text-[16px] text-ink">
          Template
        </h2>
        <p className="text-[12px] text-ink-dim">
          {ranked.length === 0
            ? "No templates in the library yet."
            : hasIntake
              ? "Suggested from their business type and intake answers. The choice is yours."
              : "Suggested from their business type. Their intake answers will sharpen this."}
        </p>
      </div>

      {ranked.length === 0 ? (
        <Link href="/sites/templates" className={linkCls}>
          Add templates
        </Link>
      ) : (
        <div className="flex flex-col gap-4">
          {chosen ? (
            <div className="flex flex-col gap-2 rounded-xs border border-amber/50 bg-amber-soft/40 p-4" data-testid="chosen-template">
              <p className="label">Chosen</p>
              <Option r={chosen} />
              <div className="flex flex-wrap gap-2">
                {chosen.template.url ? (
                  <a href={chosen.template.url} target="_blank" rel="noreferrer" className={linkCls}>
                    Open
                  </a>
                ) : null}
                {siteId ? (
                  <Button size="sm" variant="ghost" onClick={() => pick(null)} loading={pending}>
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <ul className="flex flex-col gap-4">
            {list.map((r) => (
              <li key={r.template.id} className="true-on-hover flex flex-col gap-2 border-t border-line pt-4 first:border-0 first:pt-0" data-testid="template-option">
                <Option r={r} />
                <div className="flex flex-wrap gap-2">
                  {r.template.url ? (
                    <a href={r.template.url} target="_blank" rel="noreferrer" className={linkCls}>
                      Open
                    </a>
                  ) : null}
                  {siteId ? (
                    <Button size="sm" onClick={() => pick(r.template.id, r.template.name)} loading={pending}>
                      Use this template
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {others.length > SHOWN ? (
            <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? "Show the best matches only" : `Show all ${others.length} templates`}
            </Button>
          ) : null}
          {siteId ? null : <p className="text-[12px] text-ink-dim">Add the production site to record a choice.</p>}
        </div>
      )}
    </section>
  );
}

function Option({ r }: { r: RankedTemplate }) {
  const t = r.template;
  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-4">
      <Preview src={t.image} name={t.name} />
      <div className="min-w-0">
        <p className="truncate text-[14px] text-ink">{t.name}</p>
        {r.reasons.length ? (
          <ul className="mt-2 flex flex-col gap-0 text-[12px] text-ok">
            {r.reasons.map((why) => (
              <li key={why}>{`✓ ${why}`}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[12px] text-ink-dim">No direct match with this client.</p>
        )}
        <div className="mt-2 flex flex-col gap-2">
          <Chips label="Suits" items={t.verticals.map((v) => VERTICAL_LABEL[v as Vertical] ?? v)} />
          <Chips label="Style" items={t.styles.map(styleLabel)} />
        </div>
      </div>
    </div>
  );
}
