import { monthTraffic, type CloudflareConfig } from "./cloudflare.ts";
import type { Db } from "./job.ts";

type ReportRow = { id: string; client_id: string; month: string; data: Record<string, unknown> };

/** The first moment of the month `offset` months after `month` (YYYY-MM-01), in UTC like Cloudflare's own days. */
export const monthStart = (month: string, offset = 0) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + offset, 1));

/**
 * Adds last month's traffic to reports that are still being written. The database creates the rows; a client
 * without a Web Analytics tag simply has no traffic in the report.
 */
export async function fillReports(db: Db, cloudflare: CloudflareConfig | null) {
  const reports = await db.select<ReportRow>("monthly_reports?select=id,client_id,month,data&sent_at=is.null&data->>visits=is.null");
  if (!reports.length) return { waiting: 0 };
  if (!cloudflare) return { waiting: reports.length, skipped: "Cloudflare is not connected" };
  const ids = [...new Set(reports.map((r) => r.client_id))];
  const sites = await db.select<{ client_id: string; analytics_site_tag: string }>(
    `sites?select=client_id,analytics_site_tag&kind=eq.production&status=eq.active&analytics_site_tag=not.is.null&client_id=in.(${ids.join(",")})&order=created_at`,
  );
  const tag = new Map(sites.map((s) => [s.client_id, s.analytics_site_tag]));
  let filled = 0;
  let failed = 0;
  for (const r of reports) {
    const site = tag.get(r.client_id);
    if (!site) continue;
    const traffic = await monthTraffic(cloudflare, site, monthStart(r.month), monthStart(r.month, 1));
    if (!traffic) {
      failed++;
      continue;
    }
    const before = await monthTraffic(cloudflare, site, monthStart(r.month, -1), monthStart(r.month));
    const data = { ...r.data, visits: traffic.visits, top_pages: traffic.topPages, referrers: traffic.referrers, ...(before?.visits ? { prev_visits: before.visits } : {}) };
    try {
      await db.update("monthly_reports", r.id, { data });
      filled++;
    } catch {
      failed++; // sent in the meantime, so it is locked
    }
  }
  return { waiting: reports.length, filled, failed, without_analytics: reports.filter((r) => !tag.has(r.client_id)).length };
}
