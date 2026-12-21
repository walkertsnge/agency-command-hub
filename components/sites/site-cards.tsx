"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { useToast } from "@/components/ui/toast";
import { phaseOf } from "@/lib/sites/library";
import { ago, deployView, domainView, NO_DATA, pagespeedView, sslView, uptimeView } from "@/lib/sites/format";
import { runSiteCheck } from "@/lib/sites/actions";
import type { DeployInfo } from "@/lib/sites/queries";
import { SiteDrawer, type SiteFormValues } from "./site-drawer";

export type SiteCardView = {
  id: string;
  kind: "demo" | "production";
  phase: string;
  design_url: string | null;
  label: string | null;
  provider_project_id: string | null;
  production_branch: string | null;
  repo_url: string | null;
  prod_url: string | null;
  domain: string | null;
  uptime_monitor_id: string | null;
  analytics_site_tag: string | null;
  uptime_status: string | null;
  uptime_detail: string | null;
  uptime_pct_30d: number | null;
  uptime_checked_at: string | null;
  ssl_status: string | null;
  ssl_expires_at: string | null;
  domain_expires_at: string | null;
  domain_auto_renew: boolean | null;
  pagespeed_mobile: number | null;
  pagespeed_at: string | null;
  visits_30d: number | null;
  analytics_excludes_eu: boolean | null;
  production: DeployInfo | null;
  preview: DeployInfo | null;
  errors: Record<string, { error: string; at: string }>;
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 last:border-0">
      <dt className="text-[12px] text-ink-dim">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] text-ink">{children}</dd>
    </div>
  );
}

function Deploy({ d }: { d: DeployInfo | null }) {
  if (!d) return <span className="text-ink-dim">{NO_DATA}</span>;
  const v = deployView(d.status);
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2">
      <StatusPill status={v.tone}>{v.label}</StatusPill>
      <a href={d.alias ?? d.url} target="_blank" rel="noreferrer" className="tabular text-ink-dim hover:text-ink">
        {[d.branch, d.commit_hash?.slice(0, 7)].filter(Boolean).join(" · ") || "open"}
      </a>
      <span className="text-[12px] text-ink-dim">{ago(d.created_on)}</span>
    </span>
  );
}

export function SiteCards({ clientId, sites }: { clientId: string; sites: SiteCardView[] }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<SiteFormValues | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();

  function run(siteId: string, job: "pagespeed" | "deploys" | "uptime" | "daily", title: string) {
    setBusy(`${siteId}:${job}`);
    start(async () => {
      const res = await runSiteCheck(siteId, job);
      setBusy(null);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title });
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {sites.map((s) => {
        const up = uptimeView(s);
        const ssl = sslView(s);
        const dom = domainView(s);
        const ps = pagespeedView(s.pagespeed_mobile);
        const errors = Object.entries(s.errors);
        return (
          <article key={s.id} className="rounded-xs border border-line p-4" data-testid="site-card">
            <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="label">{`${s.kind === "production" ? "Production" : "Demo"} · ${phaseOf(s.phase).label}`}</p>
                <h3 className="truncate text-[16px] text-ink">{s.label ?? s.domain ?? s.provider_project_id ?? "Untitled site"}</h3>
                {s.prod_url ? (
                  <a href={s.prod_url} target="_blank" rel="noreferrer" className="text-[13px] text-signal underline-offset-2 hover:underline">
                    {s.prod_url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                ) : (
                  <p className="text-[13px] text-ink-dim">No live URL yet</p>
                )}
                {s.design_url ? (
                  <a href={s.design_url} target="_blank" rel="noreferrer" className="block text-[13px] text-ink-dim underline-offset-2 hover:text-ink hover:underline">
                    Design file
                  </a>
                ) : null}
              </div>
              <StatusPill status={up.tone} pulse={up.tone === "danger"}>
                {up.label}
              </StatusPill>
            </header>
            <dl>
              <Row label="Pages project">{s.provider_project_id ? `${s.provider_project_id} · ${s.production_branch ?? "main"}` : <span className="text-ink-dim">Not linked</span>}</Row>
              <Row label="Production deploy">
                <Deploy d={s.production} />
              </Row>
              <Row label="Preview deploy">
                <Deploy d={s.preview} />
              </Row>
              <Row label="Uptime 30 days">{s.uptime_pct_30d != null ? <span className="tabular">{`${s.uptime_pct_30d}%`}</span> : <span className="text-ink-dim">{NO_DATA}</span>}</Row>
              <Row label="SSL">
                <StatusPill status={ssl.tone}>{ssl.label}</StatusPill>
              </Row>
              <Row label="Domain expiry">
                <StatusPill status={dom.tone}>{dom.label}</StatusPill>
              </Row>
              <Row label="PageSpeed mobile">
                <StatusPill status={ps.tone}>{ps.label}</StatusPill>
              </Row>
              <Row label="Visits 30 days">
                {s.visits_30d != null ? <span className="tabular">{s.visits_30d.toLocaleString("en-IE")}</span> : <span className="text-ink-dim">{NO_DATA}</span>}
                {s.analytics_excludes_eu ? <span className="ml-2 text-warn">Excludes EU visitors</span> : null}
              </Row>
            </dl>
            {errors.length ? (
              <ul className="mt-3 flex flex-col gap-1 text-[12px] text-warn" aria-label="Monitor errors">
                {errors.map(([job, e]) => (
                  <li key={job}>{`${job}: ${e.error} (${ago(e.at)})`}</li>
                ))}
              </ul>
            ) : null}
            <footer className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setEditing({ ...s })}>
                Edit
              </Button>
              {s.provider_project_id ? (
                <Button size="sm" loading={busy === `${s.id}:deploys`} onClick={() => run(s.id, "deploys", "Deployments refreshed")}>
                  Refresh deploys
                </Button>
              ) : null}
              {s.prod_url ? (
                <Button size="sm" loading={busy === `${s.id}:uptime`} onClick={() => run(s.id, "uptime", "Uptime checked")}>
                  Check now
                </Button>
              ) : null}
              {s.kind === "production" && s.prod_url ? (
                <Button size="sm" loading={busy === `${s.id}:pagespeed`} onClick={() => run(s.id, "pagespeed", "PageSpeed updated")}>
                  Run PageSpeed now
                </Button>
              ) : null}
            </footer>
          </article>
        );
      })}
      {editing ? <SiteDrawer clientId={clientId} initial={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
