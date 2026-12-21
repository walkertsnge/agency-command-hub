/**
 * The work of each scheduled monitor job. Each takes its dependencies, so tests can pass fakes.
 * A failure on one site is recorded on that site (sites.monitor_errors) and counted; it never
 * stops the run for the other sites.
 */
import {
  type CloudflareConfig,
  findZone,
  hostnameOf,
  latestDeployment,
  listPagesDomains,
  listRegistrations,
  madridMidnight,
  workerUsage,
  rumSummary,
  sslExpiry,
} from "./cloudflare.ts";
import { type Db, SITE_COLUMNS, type SiteRow } from "./job.ts";
import { checkWithRetry, type Fetch, pagespeedMobile, uptimeRobotMonitor } from "./uptime.ts";

type Summary = { sites: number; ok: number; failed: number; skipped: number; [k: string]: unknown };

async function eachSite(db: Db, sites: SiteRow[], job: string, fn: (s: SiteRow) => Promise<"ok" | "skipped">): Promise<Summary> {
  const out: Summary = { sites: sites.length, ok: 0, failed: 0, skipped: 0 };
  for (const site of sites) {
    try {
      const r = await fn(site);
      out[r]++;
      if (r === "ok") await db.rpc("monitor_job_error", { p_site: site.id, p_job: job, p_error: null }).catch(() => {});
    } catch (e) {
      out.failed++;
      await db.rpc("monitor_job_error", { p_site: site.id, p_job: job, p_error: (e as Error).message ?? "failed" }).catch(() => {});
    }
  }
  return out;
}

function activeSites(db: Db, filter = "") {
  return db.select<SiteRow>(`sites?select=${SITE_COLUMNS}&status=eq.active${filter}&order=created_at`);
}

function onlySite(body: Record<string, unknown>) {
  const id = typeof body.site_id === "string" && /^[0-9a-f-]{36}$/i.test(body.site_id) ? body.site_id : null;
  return id ? `&id=eq.${id}` : "";
}

// ---------------------------------------------------------------------------
// Uptime: every 5 minutes. UptimeRobot when the site has a monitor, our own check otherwise
// (and as the fallback when UptimeRobot cannot be reached).
// ---------------------------------------------------------------------------
export async function runUptime(
  db: Db,
  body: Record<string, unknown>,
  deps: { uptimeRobotKey?: string; fetch?: Fetch; retryDelayMs?: number; sleep?: (ms: number) => Promise<void> },
) {
  const sites = await activeSites(db, `${onlySite(body)}&or=(prod_url.not.is.null,uptime_monitor_id.not.is.null)`);
  return eachSite(db, sites, "uptime", async (site) => {
    if (deps.uptimeRobotKey && site.uptime_monitor_id) {
      try {
        const m = await uptimeRobotMonitor(deps.uptimeRobotKey, site.uptime_monitor_id, { fetch: deps.fetch });
        if (m.state === "up" || m.state === "down") {
          await db.rpc("monitor_record_uptime", {
            p_site: site.id,
            p_up: m.state === "up",
            p_detail: m.state === "down" ? "UptimeRobot reports down" : null,
            p_uptime_pct: m.uptimePct30d,
          });
          return "ok";
        }
      } catch {
        // fall back to our own check below
      }
    }
    if (!site.prod_url) return "skipped";
    const r = await checkWithRetry(site.prod_url, { fetch: deps.fetch, retryDelayMs: deps.retryDelayMs, sleep: deps.sleep });
    await db.rpc("monitor_record_uptime", { p_site: site.id, p_up: r.up, p_detail: r.detail });
    return "ok";
  });
}

// ---------------------------------------------------------------------------
// Deployments: every 10 minutes, latest production and preview per Pages project.
// ---------------------------------------------------------------------------
export async function runDeploys(db: Db, body: Record<string, unknown>, cf: CloudflareConfig | null, hubWorker = "agency-command-hub") {
  if (!cf) return { sites: 0, ok: 0, failed: 0, skipped: 0, note: "CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID not set" };
  // The hub's own requests today, for the health page. Best effort: it never fails the job.
  const usage = await workerUsage(cf, hubWorker, madridMidnight());
  if (usage) await db.rpc("monitor_record_health", { p_key: "worker", p_value: { ...usage, script: hubWorker } }).catch(() => {});
  const sites = await activeSites(db, `${onlySite(body)}&provider=eq.cloudflare_pages&provider_project_id=not.is.null`);
  return eachSite(db, sites, "deploys", async (site) => {
    const project = site.provider_project_id!;
    const [production, preview] = await Promise.all([latestDeployment(cf, project, "production"), latestDeployment(cf, project, "preview")]);
    await db.rpc("monitor_record_deploys", { p_site: site.id, p_production: production, p_preview: preview });
    return "ok";
  });
}

// ---------------------------------------------------------------------------
// Daily: custom domains, SSL expiry, domain registration and Web Analytics.
// ---------------------------------------------------------------------------
export async function runDaily(db: Db, body: Record<string, unknown>, cf: CloudflareConfig | null, now = new Date()) {
  if (!cf) return { sites: 0, ok: 0, failed: 0, skipped: 0, note: "CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID not set" };
  const sites = await activeSites(db, onlySite(body));
  let registrations: Awaited<ReturnType<typeof listRegistrations>> | null = null;
  try {
    registrations = await listRegistrations(cf);
  } catch {
    registrations = null; // token without Registrar permission: leave domain expiry as it is
  }

  return eachSite(db, sites, "daily", async (site) => {
    const patch: Record<string, unknown> = {};

    // Custom domain from the Pages project, when the hub does not have one yet.
    let host = hostnameOf(site.domain) ?? hostnameOf(site.prod_url);
    if (site.provider === "cloudflare_pages" && site.provider_project_id) {
      const domains = await listPagesDomains(cf, site.provider_project_id);
      const active = domains.find((d) => d.status === "active") ?? domains[0];
      if (!site.domain && active) {
        patch.domain = active.name;
        host = active.name;
      }
    }

    // SSL: only knowable when the domain's zone is on this Cloudflare account.
    if (host && !host.endsWith(".pages.dev")) {
      const zone = site.zone_id ? { id: site.zone_id } : await findZone(cf, host);
      if (zone) {
        patch.zone_id = zone.id;
        const expires = await sslExpiry(cf, zone.id, host);
        patch.ssl_expires_at = expires;
        patch.ssl_status = expires ? "active" : "unknown";
      } else {
        patch.ssl_status = "unknown";
      }
    } else if (host?.endsWith(".pages.dev")) {
      patch.ssl_status = "managed"; // pages.dev certificates are Cloudflare's own
    }

    // Domain registration (Cloudflare Registrar only).
    if (registrations && host) {
      const reg = registrations.find((r) => host === r.domain_name || host!.endsWith(`.${r.domain_name}`));
      if (reg) {
        patch.domain_expires_at = reg.expires_at;
        patch.domain_auto_renew = reg.auto_renew;
      }
    }

    // Web Analytics (best effort).
    if (site.analytics_site_tag) {
      const rum = await rumSummary(cf, site.analytics_site_tag, 30, now);
      if (rum) {
        patch.visits_30d = rum.visits;
        patch.analytics_top_pages = rum.topPages;
      }
    }

    if (Object.keys(patch).length === 0) return "skipped";
    await db.update("sites", site.id, patch);
    return "ok";
  });
}

// ---------------------------------------------------------------------------
// PageSpeed: weekly for production sites, and on demand for one site.
// ---------------------------------------------------------------------------
export async function runPagespeed(db: Db, body: Record<string, unknown>, deps: { apiKey?: string; fetch?: Fetch }, now = new Date()) {
  const sites = await activeSites(db, `${onlySite(body)}&kind=eq.production&prod_url=not.is.null`);
  return eachSite(db, sites, "pagespeed", async (site) => {
    const score = await pagespeedMobile(site.prod_url!, deps.apiKey, { fetch: deps.fetch });
    await db.update("sites", site.id, { pagespeed_mobile: score, pagespeed_at: now.toISOString() });
    return "ok";
  });
}
