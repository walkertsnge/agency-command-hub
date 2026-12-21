/**
 * Read-only Cloudflare API client for the sites monitor (spec 6.6). Plain `fetch`, no
 * runtime-specific code, so the Edge Functions (Deno) and the hub (lib/cloudflare.ts) share it.
 *
 * Shapes checked against developers.cloudflare.com/api in December 2026:
 * - Pages:      GET /accounts/{account}/pages/projects/{name}
 *               GET /accounts/{account}/pages/projects/{name}/deployments?env=production|preview
 *               GET /accounts/{account}/pages/projects/{name}/domains
 * - Zones:      GET /zones?name=example.com
 * - SSL:        GET /zones/{zone}/ssl/certificate_packs  (certificates[].expires_on)
 * - Registrar:  GET /accounts/{account}/registrar/registrations  (domain_name, expires_at, auto_renew; cursor paging)
 * - Analytics:  POST /graphql. The Web Analytics (RUM) dataset is not in the public docs, so
 *               rumSummary() is best effort and returns null on any schema error. Confirm it by
 *               introspection with the real token before relying on it.
 *
 * Token permissions: Pages Read, Zone Read, SSL and Certificates Read, Registrar Domains Read,
 * Account Analytics Read. Read-only: this module never writes.
 */

export const CF_API = "https://api.cloudflare.com/client/v4";

export type CloudflareConfig = { token: string; accountId: string; fetch?: typeof fetch };

export class CloudflareError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CloudflareError";
  }
}

type Envelope<T> = {
  success: boolean;
  errors?: { code: number; message: string }[];
  result: T;
  result_info?: { page?: number; total_pages?: number; cursor?: string };
};

async function cf<T>(cfg: CloudflareConfig, path: string, init?: RequestInit): Promise<Envelope<T>> {
  const res = await (cfg.fetch ?? fetch)(`${CF_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  let body: Envelope<T> | null = null;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    // fall through
  }
  if (!res.ok || !body || body.success === false) {
    const msg = body?.errors?.map((e) => `${e.code}: ${e.message}`).join("; ") || `HTTP ${res.status}`;
    throw new CloudflareError(`Cloudflare ${path.split("?")[0]}: ${msg}`, res.status);
  }
  return body;
}

const enc = encodeURIComponent;

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------
export type PagesDeployment = {
  id: string;
  url: string;
  environment: "production" | "preview";
  created_on: string;
  latest_stage?: { name: string; status: string } | null;
  deployment_trigger?: { type?: string; metadata?: { branch?: string; commit_hash?: string; commit_message?: string } } | null;
  aliases?: string[] | null;
  is_skipped?: boolean;
};

export type PagesProject = {
  name: string;
  subdomain: string;
  production_branch: string;
  domains?: string[];
  latest_deployment?: PagesDeployment | null;
  canonical_deployment?: PagesDeployment | null;
};

export type PagesDomain = { name: string; status: string; verification_data?: { status?: string } | null };

/** What the hub stores per deployment (sites.deploys.production / .preview). */
export type DeploySummary = {
  id: string;
  url: string;
  environment: string;
  status: "success" | "failure" | "active" | "canceled" | "skipped" | "queued";
  stage: string | null;
  created_on: string;
  branch: string | null;
  commit_hash: string | null;
  commit_message: string | null;
  alias: string | null;
};

export function summariseDeployment(d: PagesDeployment): DeploySummary {
  const stage = d.latest_stage ?? null;
  // The deploy succeeded only when its last stage is "deploy" with status "success".
  let status: DeploySummary["status"];
  if (d.is_skipped || stage?.status === "skipped") status = "skipped";
  else if (stage?.status === "failure") status = "failure";
  else if (stage?.status === "canceled") status = "canceled";
  else if (stage?.name === "deploy" && stage.status === "success") status = "success";
  else if (stage?.status === "idle" || stage?.name === "queued") status = "queued";
  else status = "active";
  const meta = d.deployment_trigger?.metadata ?? {};
  return {
    id: d.id,
    url: d.url,
    environment: d.environment,
    status,
    stage: stage?.name ?? null,
    created_on: d.created_on,
    branch: meta.branch ?? null,
    commit_hash: meta.commit_hash ?? null,
    commit_message: meta.commit_message ? meta.commit_message.split("\n")[0].slice(0, 200) : null,
    alias: d.aliases?.[0] ?? null,
  };
}

export async function getPagesProject(cfg: CloudflareConfig, project: string) {
  return (await cf<PagesProject>(cfg, `/accounts/${enc(cfg.accountId)}/pages/projects/${enc(project)}`)).result;
}

/** The most recent deployment in an environment (the API lists newest first). */
export async function latestDeployment(cfg: CloudflareConfig, project: string, env: "production" | "preview") {
  const { result } = await cf<PagesDeployment[]>(
    cfg,
    `/accounts/${enc(cfg.accountId)}/pages/projects/${enc(project)}/deployments?env=${env}&per_page=5`,
  );
  const newest = [...result].sort((a, b) => b.created_on.localeCompare(a.created_on))[0];
  return newest ? summariseDeployment(newest) : null;
}

export async function listPagesDomains(cfg: CloudflareConfig, project: string) {
  return (await cf<PagesDomain[]>(cfg, `/accounts/${enc(cfg.accountId)}/pages/projects/${enc(project)}/domains?per_page=25`)).result;
}

// ---------------------------------------------------------------------------
// Zones and SSL
// ---------------------------------------------------------------------------
/** The apex a hostname belongs to, as Cloudflare zones are named ("www.example.co.uk" needs a lookup per suffix). */
export function zoneCandidates(hostname: string) {
  const parts = hostname.toLowerCase().replace(/\.$/, "").split(".");
  const out: string[] = [];
  for (let i = 0; i <= parts.length - 2; i++) out.push(parts.slice(i).join("."));
  return out;
}

export async function findZone(cfg: CloudflareConfig, hostname: string) {
  for (const name of zoneCandidates(hostname)) {
    const { result } = await cf<{ id: string; name: string; status: string }[]>(cfg, `/zones?name=${enc(name)}&per_page=5`);
    if (result[0]) return result[0];
  }
  return null;
}

type CertificatePack = {
  status: string;
  hosts?: string[];
  certificates?: { hosts?: string[]; status?: string; expires_on?: string }[];
};

function hostMatches(pattern: string, host: string) {
  if (pattern === host) return true;
  if (pattern.startsWith("*.")) {
    const rest = pattern.slice(2);
    return host.endsWith(`.${rest}`) && host.split(".").length === rest.split(".").length + 1;
  }
  return false;
}

/** Earliest expiry among active certificates that cover `host`. Null if none is found. */
export function certificateExpiry(packs: CertificatePack[], host: string): string | null {
  const dates: string[] = [];
  for (const pack of packs) {
    if (pack.status !== "active") continue;
    for (const c of pack.certificates ?? []) {
      const hosts = c.hosts ?? pack.hosts ?? [];
      if (c.expires_on && hosts.some((h) => hostMatches(h.toLowerCase(), host.toLowerCase()))) dates.push(c.expires_on);
    }
  }
  return dates.sort()[0] ?? null;
}

export async function sslExpiry(cfg: CloudflareConfig, zoneId: string, host: string) {
  const { result } = await cf<CertificatePack[]>(cfg, `/zones/${enc(zoneId)}/ssl/certificate_packs?per_page=50`);
  return certificateExpiry(result, host);
}

// ---------------------------------------------------------------------------
// Registrar
// ---------------------------------------------------------------------------
export type Registration = { domain_name: string; expires_at: string | null; auto_renew: boolean; status?: string };

export async function listRegistrations(cfg: CloudflareConfig) {
  const out: Registration[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page++) {
    const { result, result_info } = await cf<Registration[]>(
      cfg,
      `/accounts/${enc(cfg.accountId)}/registrar/registrations?per_page=50${cursor ? `&cursor=${enc(cursor)}` : ""}`,
    );
    out.push(...result);
    cursor = result_info?.cursor ?? "";
    if (!cursor) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Web Analytics (best effort, see the note at the top)
// ---------------------------------------------------------------------------
export type RumSummary = { visits: number; pageViews: number; topPages: { path: string; views: number }[] };

export async function rumSummary(cfg: CloudflareConfig, siteTag: string, days = 30, now = new Date()): Promise<RumSummary | null> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const query = `query ($account: string!, $site: string!, $since: Time!, $until: Time!) {
    viewer { accounts(filter: { accountTag: $account }) {
      total: rumPageloadEventsAdaptiveGroups(limit: 1, filter: { siteTag: $site, datetime_geq: $since, datetime_leq: $until }) {
        count sum { visits }
      }
      pages: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [count_DESC], filter: { siteTag: $site, datetime_geq: $since, datetime_leq: $until }) {
        count dimensions { requestPath }
      }
    } }
  }`;
  try {
    const res = await (cfg.fetch ?? fetch)(`${CF_API}/graphql`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { account: cfg.accountId, site: siteTag, since, until: now.toISOString() } }),
    });
    const body = (await res.json()) as {
      data?: { viewer?: { accounts?: { total?: { count: number; sum?: { visits?: number } }[]; pages?: { count: number; dimensions?: { requestPath?: string } }[] }[] } };
      errors?: unknown[];
    };
    const acct = body.data?.viewer?.accounts?.[0];
    if (!res.ok || body.errors?.length || !acct) return null;
    return {
      visits: acct.total?.[0]?.sum?.visits ?? 0,
      pageViews: acct.total?.[0]?.count ?? 0,
      topPages: (acct.pages ?? []).map((p) => ({ path: p.dimensions?.requestPath ?? "/", views: p.count })),
    };
  } catch {
    return null;
  }
}

export type MonthTraffic = { visits: number; topPages: { path: string; views: number }[]; referrers: { host: string; views: number }[] };

/** Visits, top pages and referrers between two moments, for the monthly report. Null when Cloudflare has no answer. */
export async function monthTraffic(cfg: CloudflareConfig, siteTag: string, from: Date, until: Date): Promise<MonthTraffic | null> {
  const filter = "filter: { siteTag: $site, datetime_geq: $since, datetime_lt: $until }";
  const query = `query ($account: string!, $site: string!, $since: Time!, $until: Time!) {
    viewer { accounts(filter: { accountTag: $account }) {
      total: rumPageloadEventsAdaptiveGroups(limit: 1, ${filter}) { count sum { visits } }
      pages: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [count_DESC], ${filter}) { count dimensions { requestPath } }
      referrers: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [sum_visits_DESC], ${filter}) { count sum { visits } dimensions { refererHost } }
    } }
  }`;
  type Group = { count: number; sum?: { visits?: number }; dimensions?: { requestPath?: string; refererHost?: string } };
  try {
    const res = await (cfg.fetch ?? fetch)(`${CF_API}/graphql`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { account: cfg.accountId, site: siteTag, since: from.toISOString(), until: until.toISOString() } }),
    });
    const body = (await res.json()) as { data?: { viewer?: { accounts?: { total?: Group[]; pages?: Group[]; referrers?: Group[] }[] } }; errors?: unknown[] };
    const acct = body.data?.viewer?.accounts?.[0];
    if (!res.ok || body.errors?.length || !acct) return null;
    return {
      visits: acct.total?.[0]?.sum?.visits ?? 0,
      topPages: (acct.pages ?? []).map((p) => ({ path: p.dimensions?.requestPath ?? "/", views: p.count })),
      referrers: (acct.referrers ?? []).map((p) => ({ host: p.dimensions?.refererHost ?? "", views: p.sum?.visits ?? 0 })).filter((p) => p.views > 0),
    };
  } catch {
    return null;
  }
}

/** Hostname of a URL or bare domain, lowercased; null if it cannot be parsed. */
export function hostnameOf(value: string | null | undefined) {
  if (!value) return null;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// The hub's own Worker: requests and errors since midnight Madrid (free plan: 100,000 requests a day).
// Dataset workersInvocationsAdaptive, as in Cloudflare's "Querying Workers metrics" tutorial.
// ---------------------------------------------------------------------------
export type WorkerUsage = { requests: number; errors: number; cpuP99Ms: number | null; since: string };

export async function workerUsage(cfg: CloudflareConfig, scriptName: string, since: Date, now = new Date()): Promise<WorkerUsage | null> {
  const query = `query ($account: string!, $script: string!, $since: Time!, $until: Time!) {
    viewer { accounts(filter: { accountTag: $account }) {
      workersInvocationsAdaptive(limit: 100, filter: { scriptName: $script, datetime_geq: $since, datetime_leq: $until }) {
        sum { requests errors }
        quantiles { cpuTimeP99 }
      }
    } }
  }`;
  try {
    const res = await (cfg.fetch ?? fetch)(`${CF_API}/graphql`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { account: cfg.accountId, script: scriptName, since: since.toISOString(), until: now.toISOString() } }),
    });
    const body = (await res.json()) as {
      data?: { viewer?: { accounts?: { workersInvocationsAdaptive?: { sum?: { requests?: number; errors?: number }; quantiles?: { cpuTimeP99?: number } }[] }[] } };
      errors?: unknown[];
    };
    const rows = body.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive;
    if (!res.ok || body.errors?.length || !rows) return null;
    const p99 = rows.map((r) => r.quantiles?.cpuTimeP99).filter((v): v is number => typeof v === "number");
    return {
      requests: rows.reduce((n, r) => n + (r.sum?.requests ?? 0), 0),
      errors: rows.reduce((n, r) => n + (r.sum?.errors ?? 0), 0),
      // cpuTimeP99 is in microseconds.
      cpuP99Ms: p99.length ? Math.round(Math.max(...p99) / 100) / 10 : null,
      since: since.toISOString(),
    };
  } catch {
    return null;
  }
}

/** Midnight in Madrid, as an instant. */
export function madridMidnight(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => ((acc[p.type] = p.value), acc), {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset);
}
