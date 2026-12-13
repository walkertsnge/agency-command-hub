/**
 * Uptime checks for the sites monitor (spec 6.6). No runtime-specific code.
 *
 * 1. Our own check: HEAD (GET when HEAD is refused) with a timeout. A failure is retried once
 *    after a short pause inside the same run, so one blip does not page anyone, and a real outage
 *    is confirmed within one 5-minute schedule tick.
 * 2. UptimeRobot (the agency's existing monitors), v3 REST API with a Bearer key:
 *    GET https://api.uptimerobot.com/v3/monitors/{id}            -> status (UP, DOWN, LOOKS_DOWN, PAUSED, STARTED)
 *    GET https://api.uptimerobot.com/v3/monitors/{id}/stats/uptime?from&to -> uptime (0-100)
 *    Field names come from UptimeRobot's OpenAPI spec (December 2026); parsing is defensive and
 *    the result is only used when it parses. Confirm with the real key.
 */

export type Fetch = typeof fetch;
export type CheckResult = { up: boolean; status: number | null; detail: string | null; ms: number };

const UA = "AgencyCommandHub-UptimeCheck/1.0";

export async function checkUrl(url: string, opts: { fetch?: Fetch; timeoutMs?: number } = {}): Promise<CheckResult> {
  const f = opts.fetch ?? fetch;
  const started = Date.now();
  const attempt = async (method: "HEAD" | "GET") => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 10_000);
    try {
      const res = await f(url, { method, redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA } });
      // Drain the body so the connection can close.
      await res.body?.cancel().catch(() => {});
      return res.status;
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let status = await attempt("HEAD");
    if (status === 405 || status === 501) status = await attempt("GET");
    const up = status < 400;
    return { up, status, detail: up ? null : `HTTP ${status}`, ms: Date.now() - started };
  } catch (e) {
    const err = e as Error;
    const detail = err.name === "AbortError" ? "timed out" : (err.message || "request failed").slice(0, 120);
    return { up: false, status: null, detail, ms: Date.now() - started };
  }
}

/** Checks, and if the first check fails, waits `retryDelayMs` and checks once more. */
export async function checkWithRetry(
  url: string,
  opts: { fetch?: Fetch; timeoutMs?: number; retryDelayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<CheckResult & { retried: boolean }> {
  const first = await checkUrl(url, opts);
  if (first.up) return { ...first, retried: false };
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  await sleep(opts.retryDelayMs ?? 20_000);
  const second = await checkUrl(url, opts);
  return { ...second, retried: true };
}

// ---------------------------------------------------------------------------
// UptimeRobot v3
// ---------------------------------------------------------------------------
export const UPTIMEROBOT_API = "https://api.uptimerobot.com/v3";

export type MonitorState = { state: "up" | "down" | "paused" | "unknown"; uptimePct30d: number | null };

export function mapMonitorStatus(status: unknown): MonitorState["state"] {
  const s = String(status ?? "").toUpperCase();
  if (s === "UP") return "up";
  if (s === "DOWN" || s === "LOOKS_DOWN") return "down";
  if (s === "PAUSED") return "paused";
  return "unknown";
}

export async function uptimeRobotMonitor(apiKey: string, monitorId: string, opts: { fetch?: Fetch; now?: Date } = {}): Promise<MonitorState> {
  const f = opts.fetch ?? fetch;
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
  const id = encodeURIComponent(monitorId);

  const res = await f(`${UPTIMEROBOT_API}/monitors/${id}`, { headers });
  if (!res.ok) throw new Error(`UptimeRobot monitor ${monitorId}: HTTP ${res.status}`);
  const body = (await res.json()) as { status?: unknown; data?: { status?: unknown } };
  const state = mapMonitorStatus(body.status ?? body.data?.status);

  let uptimePct30d: number | null = null;
  const now = opts.now ?? new Date();
  const from = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  try {
    const stats = await f(`${UPTIMEROBOT_API}/monitors/${id}/stats/uptime?from=${encodeURIComponent(from)}&to=${encodeURIComponent(now.toISOString())}`, { headers });
    if (stats.ok) {
      const s = (await stats.json()) as { uptime?: unknown; data?: { uptime?: unknown } };
      const n = Number(s.uptime ?? s.data?.uptime);
      if (Number.isFinite(n) && n >= 0 && n <= 100) uptimePct30d = Math.round(n * 100) / 100;
    }
  } catch {
    // uptime % is optional
  }
  return { state, uptimePct30d };
}

// ---------------------------------------------------------------------------
// PageSpeed Insights v5
// ---------------------------------------------------------------------------
export const PAGESPEED_API = "https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed";

/** Mobile performance score 0-100 (lighthouseResult.categories.performance.score is 0-1). */
export async function pagespeedMobile(url: string, apiKey: string | undefined, opts: { fetch?: Fetch } = {}): Promise<number> {
  const q = new URLSearchParams({ url, strategy: "mobile", category: "performance" });
  if (apiKey) q.set("key", apiKey);
  const res = await (opts.fetch ?? fetch)(`${PAGESPEED_API}?${q}`);
  const body = (await res.json().catch(() => null)) as { lighthouseResult?: { categories?: { performance?: { score?: number | null } } }; error?: { message?: string } } | null;
  if (!res.ok) throw new Error(`PageSpeed: ${body?.error?.message ?? `HTTP ${res.status}`}`);
  const score = body?.lighthouseResult?.categories?.performance?.score;
  if (typeof score !== "number") throw new Error("PageSpeed: no performance score in the response");
  return Math.round(score * 100);
}
