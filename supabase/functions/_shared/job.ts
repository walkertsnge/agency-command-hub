/**
 * Shared plumbing for the scheduled monitor functions: shared-secret check, a tiny PostgREST
 * client with the service key, and the job_runs log. No runtime-specific code: the entry
 * files read Deno.env and pass the values in.
 */

export type JobEnv = { supabaseUrl: string; serviceKey: string; cronSecret: string };

/** Constant-time comparison of the x-cron-secret header with CRON_SECRET. */
export function secretMatches(given: string | null, expected: string) {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function db(env: JobEnv, f: typeof fetch = fetch) {
  const headers = { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, "Content-Type": "application/json" };
  const base = `${env.supabaseUrl}/rest/v1`;
  return {
    async select<T>(pathAndQuery: string): Promise<T[]> {
      const res = await f(`${base}/${pathAndQuery}`, { headers });
      if (!res.ok) throw new Error(`select ${pathAndQuery.split("?")[0]}: HTTP ${res.status} ${await res.text()}`);
      return (await res.json()) as T[];
    },
    /** The function's result, or null when it returns nothing. */
    async rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
      const res = await f(`${base}/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args) });
      if (!res.ok) throw new Error(`rpc ${name}: HTTP ${res.status} ${await res.text()}`);
      const body = await res.text();
      return body ? JSON.parse(body) : null;
    },
    async update(table: string, id: string, patch: Record<string, unknown>) {
      const res = await f(`${base}/${table}?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(`update ${table}: HTTP ${res.status} ${await res.text()}`);
    },
    async insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
      const res = await f(`${base}/${table}`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify(row),
      });
      if (!res.ok) throw new Error(`insert ${table}: HTTP ${res.status} ${await res.text()}`);
      return ((await res.json()) as T[])[0];
    },
  };
}

export type Db = ReturnType<typeof db>;

export type SiteRow = {
  id: string;
  client_id: string;
  kind: "demo" | "production";
  label: string | null;
  provider: string;
  provider_project_id: string | null;
  prod_url: string | null;
  preview_url: string | null;
  domain: string | null;
  zone_id: string | null;
  uptime_monitor_id: string | null;
  analytics_site_tag: string | null;
  status: string;
};

export const SITE_COLUMNS =
  "id,client_id,kind,label,provider,provider_project_id,prod_url,preview_url,domain,zone_id,uptime_monitor_id,analytics_site_tag,status";

/**
 * Runs a job: checks the secret, logs a job_runs row, runs `work`, and records the outcome.
 * `work` returns a JSON-able summary. Per-site failures should be caught inside `work` and
 * counted, so one bad site never stops the others.
 */
export async function runJob(
  req: Request,
  env: JobEnv,
  job: string,
  work: (ctx: { db: Db; body: Record<string, unknown> }) => Promise<Record<string, unknown>>,
  f: typeof fetch = fetch,
): Promise<Response> {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!secretMatches(req.headers.get("x-cron-secret"), env.cronSecret)) return new Response("Unauthorized", { status: 401 });

  const client = db(env, f);
  const body = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const run = await client.insert<{ id: string }>("job_runs", { job }).catch(() => null);
  try {
    const summary = await work({ db: client, body });
    if (run) await client.update("job_runs", run.id, { finished_at: new Date().toISOString(), ok: true, detail: summary }).catch(() => {});
    return Response.json({ ok: true, summary });
  } catch (e) {
    const message = (e as Error).message?.slice(0, 500) ?? "failed";
    if (run) await client.update("job_runs", run.id, { finished_at: new Date().toISOString(), ok: false, detail: { error: message } }).catch(() => {});
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
