import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { ago, deployView, domainView, NO_DATA, pagespeedView, sslView, uptimeView } from "@/lib/sites/format";
import { deploysOf, lastJobRuns, listAllSites } from "@/lib/sites/queries";

export const metadata: Metadata = { title: "Monitoring · Sites" };

const JOB_LABEL: Record<string, string> = {
  "monitor-uptime": "Uptime (every 5 min)",
  "monitor-deploys": "Deploys (every 10 min)",
  "monitor-daily": "SSL, domains, analytics (daily)",
  "monitor-pagespeed": "PageSpeed (weekly)",
};

const dim = (text = NO_DATA) => <span className="text-ink-dim">{text}</span>;

export default async function MonitoringPage() {
  const [all, runs] = await Promise.all([listAllSites(), lastJobRuns()]);
  // Designs have nothing deployed yet and archived builds are no longer checked.
  const sites = all.filter((s) => s.status === "active" && s.phase !== "design");
  const down = sites.filter((s) => s.uptime_status === "down").length;

  return (
    <>
      <p className="mb-4 max-w-prose text-[14px] text-ink-dim">
        {sites.length
          ? `${sites.length} site${sites.length === 1 ? "" : "s"} monitored${down ? ` · ${down} down` : ""}. Data from Cloudflare Pages, Registrar, SSL, Web Analytics, UptimeRobot and PageSpeed.`
          : "No site is monitored yet. Link a build to Cloudflare Pages on its client's Sites tab to start."}
      </p>
      <Table caption="Every site with deploys, uptime, SSL, domain expiry, PageSpeed and visits" data-testid="sites-table">
        <THead>
          <Tr>
            <Th>Client</Th>
            <Th>URL</Th>
            <Th>Pages project</Th>
            <Th>Last production deploy</Th>
            <Th>Latest preview</Th>
            <Th>Uptime</Th>
            <Th numeric>30 d</Th>
            <Th>SSL expiry</Th>
            <Th>Domain expiry</Th>
            <Th numeric>PageSpeed</Th>
            <Th numeric>Visits 30 d</Th>
          </Tr>
        </THead>
        <TBody>
          {sites.length === 0 ? <TEmpty colSpan={11} /> : null}
          {sites.map((s) => {
            const client = s.clients as { slug: string; business_name: string } | null;
            const { production, preview } = deploysOf(s);
            const up = uptimeView(s);
            const ssl = sslView(s);
            const dom = domainView(s);
            const ps = pagespeedView(s.pagespeed_mobile);
            const prod = deployView(production?.status ?? s.last_deploy_status);
            const errors = Object.keys((s.monitor_errors ?? {}) as object);
            return (
              <Tr key={s.id}>
                <Td>
                  {client ? (
                    <Link href={`/clients/${client.slug}/sites`} className="text-ink hover:text-signal">
                      {client.business_name}
                    </Link>
                  ) : (
                    dim("Unknown")
                  )}
                  <span className="block text-[12px] text-ink-dim">{s.kind === "production" ? "Production" : "Demo"}{s.label ? ` · ${s.label}` : ""}</span>
                </Td>
                <Td>
                  {s.prod_url ? (
                    <a href={s.prod_url} target="_blank" rel="noreferrer" className="text-signal underline-offset-2 hover:underline">
                      {s.prod_url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  ) : (
                    dim()
                  )}
                </Td>
                <Td className="tabular">
                  {s.provider_project_id ?? dim("Not linked")}
                  {s.provider_project_id ? <span className="block text-[12px] text-ink-dim">{s.production_branch ?? "main"}</span> : null}
                </Td>
                <Td>
                  {production || s.last_deploy_at ? (
                    <>
                      <StatusPill status={prod.tone}>{prod.label}</StatusPill>
                      <span className="block text-[12px] text-ink-dim">
                        {[ago(production?.created_on ?? s.last_deploy_at), production?.commit_hash?.slice(0, 7) ?? s.last_deploy_commit?.slice(0, 7)].filter(Boolean).join(" · ")}
                      </span>
                      {production?.commit_message ? <span className="block max-w-[220px] truncate text-[12px] text-ink-dim">{production.commit_message}</span> : null}
                    </>
                  ) : (
                    dim()
                  )}
                </Td>
                <Td>
                  {preview ? (
                    <>
                      <a href={preview.alias ?? preview.url} target="_blank" rel="noreferrer" className="text-ink hover:text-signal">
                        {preview.branch ?? "preview"}
                      </a>
                      <span className="block text-[12px] text-ink-dim">{`${deployView(preview.status).label} · ${ago(preview.created_on)}`}</span>
                    </>
                  ) : (
                    dim()
                  )}
                </Td>
                <Td>
                  <StatusPill status={up.tone} pulse={up.tone === "danger"}>
                    {up.label}
                  </StatusPill>
                  {s.uptime_checked_at ? <span className="block text-[12px] text-ink-dim">{ago(s.uptime_checked_at)}</span> : null}
                </Td>
                <Td numeric>{s.uptime_pct_30d != null ? `${s.uptime_pct_30d}%` : dim()}</Td>
                <Td>
                  <StatusPill status={ssl.tone}>{ssl.label}</StatusPill>
                </Td>
                <Td>
                  <StatusPill status={dom.tone}>{dom.label}</StatusPill>
                </Td>
                <Td numeric>
                  <StatusPill status={ps.tone}>{ps.label}</StatusPill>
                </Td>
                <Td numeric>
                  {s.visits_30d != null ? s.visits_30d.toLocaleString("en-IE") : dim()}
                  {s.analytics_excludes_eu ? <span className="block text-[12px] text-warn">Excludes EU visitors</span> : null}
                  {errors.length ? <span className="block text-[12px] text-warn">{`Check failed: ${errors.join(", ")}`}</span> : null}
                </Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>

      <section aria-labelledby="jobs-h" className="mt-8">
        <h2 id="jobs-h" className="label mb-4">
          Monitor jobs
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(JOB_LABEL).map(([job, label]) => {
            const run = runs.find((r) => r.job === job);
            const detail = (run?.detail ?? {}) as { note?: unknown; sites?: unknown; failed?: unknown };
            const note = typeof detail.note === "string" ? detail.note : null;
            const counts = typeof detail.sites === "number" ? `${detail.sites} checked${typeof detail.failed === "number" && detail.failed ? `, ${detail.failed} failed` : ""}` : null;
            return (
              <li key={job} className="rounded-xs border border-line px-4 py-2">
                <p className="text-[14px] text-ink">{label}</p>
                <p className="text-[12px] text-ink-dim">
                  {run ? (
                    <>
                      <span className={run.ok === false ? "text-danger" : run.ok ? "text-ok" : "text-ink-dim"}>{run.ok === false ? "Failed" : run.ok ? "OK" : "Running"}</span>
                      {` · ${ago(run.started_at)}`}
                      {counts ? ` · ${counts}` : null}
                    </>
                  ) : (
                    "Not run yet"
                  )}
                </p>
                {note ? <p className="mt-2 text-[12px] text-warn">{`Skipped: ${note}`}</p> : null}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
