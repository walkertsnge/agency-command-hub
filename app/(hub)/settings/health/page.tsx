import type { Metadata } from "next";
import Link from "next/link";
import { ResolveErrorButton } from "@/components/settings/resolve-error-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill, type Status } from "@/components/ui/status-pill";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { requireMember } from "@/lib/auth/session";
import { formatInt } from "@/lib/format";
import { formatBytes, jobView, LIMITS, overall, usage, type HealthSummary } from "@/lib/health";
import { ago } from "@/lib/sites/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Health" };

function Meter({ label, value, detail, pct, status, source }: { label: string; value: string; detail: string; pct: number | null; status: Status; source: string }) {
  return (
    <figure className="panel flex flex-col gap-2 p-6" title={`Source: ${source}`}>
      <figcaption className="label">{label}</figcaption>
      <p className="tabular text-[24px] leading-none font-medium text-ink">{value}</p>
      {pct != null ? (
        <div className="h-2 w-full overflow-hidden rounded-xs bg-line" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className={status === "danger" ? "h-full rounded-xs bg-danger" : status === "warn" ? "hatch-warn h-full rounded-xs" : "h-full rounded-xs bg-ink-dim"} style={{ width: `${Math.max(pct, 1)}%` }} />
        </div>
      ) : null}
      <p className="text-[12px] text-ink-dim">{detail}</p>
    </figure>
  );
}

export default async function HealthPage() {
  await requireMember();
  const supabase = await createClient();
  const [summaryQ, errorsQ] = await Promise.all([
    supabase.rpc("health_summary"),
    supabase.from("app_errors").select("id, source, path, message, digest, count, last_seen_at").is("resolved_at", null).order("last_seen_at", { ascending: false }).limit(25),
  ]);

  if (summaryQ.error || !summaryQ.data) {
    return (
      <>
        <PageHeader eyebrow="Settings" title="Health" />
        <EmptyState title="Health could not be read">The database did not answer. If this lasts, check the Supabase dashboard.</EmptyState>
      </>
    );
  }

  const h = summaryQ.data as unknown as HealthSummary;
  const now = new Date(h.checked_at);
  const jobs = h.jobs.map((j) => jobView(j, now));
  const head = overall(jobs, h);
  const db = usage(h.database_bytes, LIMITS.databaseBytes);
  const files = h.storage_bytes == null ? null : usage(h.storage_bytes, LIMITS.storageBytes);
  const worker = h.metrics.worker;
  const requests = worker ? usage(worker.requests, LIMITS.workerRequestsPerDay) : null;
  const errors = errorsQ.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Health"
        description="Whether the hub, its scheduled jobs and the free plans it runs on are fine. Checked each time you open this page."
        actions={<StatusPill status={head.status}>{head.text}</StatusPill>}
      />

      <section aria-labelledby="usage" className="mb-10">
        <h2 id="usage" className="label mb-4">Usage</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Meter
            label="Hub requests today"
            value={worker ? formatInt(worker.requests) : "Not online yet"}
            detail={
              worker
                ? worker.requests === 0
                  ? `of ${formatInt(LIMITS.workerRequestsPerDay)} a day · no requests yet today (or the hub is not deployed) · updated ${ago(worker.updated_at, now)}`
                  : `of ${formatInt(LIMITS.workerRequestsPerDay)} a day · ${worker.errors} errors${worker.cpuP99Ms != null ? ` · slowest CPU ${worker.cpuP99Ms} ms of ${LIMITS.workerCpuMs}` : ""} · updated ${ago(worker.updated_at, now)}`
                : "Counted from Cloudflare once the hub is deployed"
            }
            pct={requests?.pct ?? null}
            status={requests?.status ?? "neutral"}
            source="Cloudflare Workers analytics, read every 10 minutes"
          />
          <Meter
            label="Database"
            value={formatBytes(h.database_bytes)}
            detail={`of 500 MB on the free plan (${db.pct}%). Past 500 MB it turns read-only.`}
            pct={db.pct}
            status={db.status}
            source="Postgres database size"
          />
          <Meter
            label="Files"
            value={h.storage_bytes == null ? "No data yet" : formatBytes(h.storage_bytes)}
            detail={files ? `of 1 GB on the free plan (${files.pct}%)` : "Logos, photos and documents"}
            pct={files?.pct ?? null}
            status={files?.status ?? "neutral"}
            source="Supabase Storage, all files"
          />
          <Meter
            label="Background runs today"
            value={formatInt(h.function_runs_today)}
            detail={`${h.function_failures_today} failed · ${h.failed_calls_24h ?? "–"} failed calls in 24 h`}
            pct={null}
            status={h.function_failures_today ? "warn" : "ok"}
            source="job_runs and pg_net responses"
          />
        </div>
      </section>

      <section aria-labelledby="jobs" className="mb-10">
        <h2 id="jobs" className="label mb-4">Scheduled jobs</h2>
        <Table caption="Scheduled jobs" className="max-w-5xl">
          <THead>
            <Tr>
              <Th>Job</Th>
              <Th>Runs</Th>
              <Th>Last run</Th>
              <Th>Result</Th>
            </Tr>
          </THead>
          <TBody>
            {jobs.length === 0 ? <TEmpty colSpan={4}>No scheduled jobs found</TEmpty> : null}
            {jobs.map((j) => (
              <Tr key={j.name}>
                <Td>
                  <span className="text-ink">{j.label}</span>
                  <span className="tabular block text-[12px] text-ink-faint">{j.name}</span>
                </Td>
                <Td className="tabular text-ink-dim">{j.schedule}</Td>
                <Td className="tabular text-ink-dim">{ago(j.lastRun, now) ?? "Never"}</Td>
                <Td>
                  <StatusPill status={j.status}>{j.result}</StatusPill>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </section>

      <section aria-labelledby="errors" className="mb-10 max-w-5xl">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="errors" className="label">Errors</h2>
          <span className="tabular text-[12px] text-ink-dim">{h.errors_24h} in the last 24 hours</span>
        </div>
        {errors.length === 0 ? (
          <EmptyState title="No open errors" compact>
            When a page breaks, for you or for a client on a form, it appears here with the page it happened on.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-glass-solid" data-testid="app-errors">
            {errors.map((e) => (
              <li key={e.id} className="flex flex-wrap items-start justify-between gap-4 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-ink">{e.message}</p>
                  <p className="tabular mt-2 text-[12px] text-ink-dim">
                    {e.source === "server" ? "Server" : "Browser"} · {e.path ?? "unknown page"} · {e.count === 1 ? "once" : `${e.count} times`} · last {ago(e.last_seen_at, now)}
                    {e.digest ? ` · ref ${e.digest}` : ""}
                  </p>
                </div>
                <ResolveErrorButton id={e.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="max-w-prose text-[14px] text-ink-dim">
        Connection status for Stripe, Cloudflare and the other services is under{" "}
        <Link href="/settings/integrations" className="text-amber underline-offset-4 hover:underline">Integrations</Link>. Backups are explained in docs/BACKUPS.md.
      </p>
    </>
  );
}
