import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { DB_URL } from "./helpers";

/**
 * M3 acceptance: a simulated downtime raises a critical alert within 10 minutes.
 *
 * Calls the real monitor-uptime Edge Function (served by `supabase functions serve` in CI) for a
 * production site whose URL refuses connections. In production pg_cron runs this every 5 minutes
 * and the function retries once after 20 s, so an outage is confirmed and alerted within one tick
 * (about 5.5 minutes at worst), inside the 10-minute target.
 */
const FUNCTIONS_URL = process.env.FUNCTIONS_URL;
const CRON_SECRET = process.env.CRON_SECRET;
const enabled = Boolean(DB_URL && FUNCTIONS_URL && CRON_SECRET);

const created: string[] = [];

async function withDb<T>(fn: (db: pg.Client) => Promise<T>) {
  const db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

function invoke(fn: string, body: unknown, secret = CRON_SECRET!) {
  return fetch(`${FUNCTIONS_URL}/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-cron-secret": secret },
    body: JSON.stringify(body),
  });
}

describe.skipIf(!enabled)("monitor-uptime Edge Function", () => {
  afterAll(async () => {
    if (!created.length) return;
    await withDb((db) => db.query("delete from public.clients where id = any($1)", [created]));
  });

  it("refuses calls without the shared secret", async () => {
    const res = await invoke("monitor-uptime", {}, "wrong-secret");
    expect(res.status).toBe(401);
  });

  it("a site that stops answering gets a critical site_down alert from one run", async () => {
    // Committed rows: the function reads them through the API, outside any test transaction.
    const { clientId, siteId } = await withDb(async (db) => {
      const slug = `down-${randomBytes(4).toString("hex")}`;
      const c = await db.query("insert into public.clients (slug, business_name) values ($1, 'Downtime Test') returning id", [slug]);
      // Port 9 (discard) refuses connections inside the function container: a dead site.
      const s = await db.query(
        "insert into public.sites (client_id, kind, prod_url, domain) values ($1, 'production', 'http://127.0.0.1:9/', 'down-test.invalid') returning id",
        [c.rows[0].id],
      );
      return { clientId: c.rows[0].id as string, siteId: s.rows[0].id as string };
    });
    created.push(clientId);

    const started = Date.now();
    const res = await invoke("monitor-uptime", { site_id: siteId, retry_delay_ms: 0 });
    const body = await res.json();
    expect(res.status, JSON.stringify(body)).toBe(200);
    expect(body).toMatchObject({ ok: true, summary: { sites: 1, ok: 1, failed: 0 } });
    expect(Date.now() - started).toBeLessThan(60_000);

    const result = await withDb(async (db) => {
      const site = await db.query("select uptime_status, uptime_detail from public.sites where id = $1", [siteId]);
      const alerts = await db.query(
        "select rule, severity::text, message, link from public.alerts where entity_ref = $1 and resolved_at is null",
        [`site:${siteId}`],
      );
      const run = await db.query("select ok from public.job_runs where job = 'monitor-uptime' order by started_at desc limit 1");
      return { site: site.rows[0], alerts: alerts.rows, run: run.rows[0] };
    });

    expect(result.site.uptime_status).toBe("down");
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0]).toMatchObject({ rule: "site_down", severity: "critical" });
    expect(result.alerts[0].message).toContain("down-test.invalid is down");
    expect(result.run.ok).toBe(true);
  });
});
