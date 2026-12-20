import { randomBytes } from "node:crypto";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

async function createClientRow(db: pg.Client) {
  const slug = `site-${randomBytes(4).toString("hex")}`;
  const { rows } = await db.query("insert into public.clients (slug, business_name) values ($1, 'Test Builders') returning id", [slug]);
  return rows[0].id as string;
}

async function createSite(db: pg.Client, clientId: string, kind: "production" | "demo" = "production") {
  const { rows } = await db.query(
    "insert into public.sites (client_id, kind, prod_url, domain) values ($1, $2, 'https://example.com', 'example.com') returning id",
    [clientId, kind],
  );
  return rows[0].id as string;
}

async function openAlerts(db: pg.Client, siteId: string) {
  const { rows } = await db.query(
    "select rule, severity::text from public.alerts where entity_ref = $1 and resolved_at is null order by rule",
    [`site:${siteId}`],
  );
  return rows as { rule: string; severity: string }[];
}

describe.skipIf(!DB_URL)("build checklist", () => {
  it("creating a production site creates its checklist from the active template; a demo site gets none", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      await actAs(db, owner);
      const prod = await createSite(db, client, "production");
      const demo = await createSite(db, client, "demo");

      const { rows } = await db.query("select count(*)::int as n, count(*) filter (where requires_evidence)::int as evidence from public.checklist_items where site_id = $1", [prod]);
      expect(rows[0].n).toBe(39);
      expect(rows[0].evidence).toBe(3);
      const none = await db.query("select count(*)::int as n from public.checklist_items where site_id = $1", [demo]);
      expect(none.rows[0].n).toBe(0);

      const progress = await db.query("select pct, total, done from public.site_progress where site_id = $1", [prod]);
      expect(progress.rows[0]).toMatchObject({ pct: 0, total: 37, done: 0 });
    });
  });

  it("blocks ticking sign-off without an evidence file, and allows it with one", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      await actAs(db, owner);
      const site = await createSite(db, client);

      const blocked = await tryQuery(db, "update public.checklist_items set done = true where site_id = $1 and key = 'signoff.written'", [site]);
      expect(blocked.error?.message).toMatch(/evidence_required/);

      const { rows } = await db.query(
        "insert into public.documents (client_id, category, path, title, uploaded_by) values ($1, 'written_approval', $2, 'Sign-off email', $3) returning id",
        [client, `${client}/documents/signoff.pdf`, owner],
      );
      const ok = await tryQuery(db, "update public.checklist_items set evidence_document_id = $2, done = true where site_id = $1 and key = 'signoff.written'", [site, rows[0].id]);
      expect(ok.error).toBeNull();
      const log = await db.query("select approved, approved_by from public.approval_log where action_type = 'checklist_signoff'");
      expect(log.rows).toHaveLength(1);
      expect(log.rows[0].approved.evidence).toBeTruthy();
      const item = await db.query("select done, done_by, done_at from public.checklist_items where site_id = $1 and key = 'signoff.written'", [site]);
      expect(item.rows[0].done).toBe(true);
      expect(item.rows[0].done_by).toBe(owner);
      expect(item.rows[0].done_at).not.toBeNull();
    });
  });

  it("blocks the domain step until the sign-off is ticked", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      await actAs(db, owner);
      const site = await createSite(db, client);
      const early = await tryQuery(db, "update public.checklist_items set done = true where site_id = $1 and key = 'domain.ttl'", [site]);
      expect(early.error?.message).toMatch(/signoff_required/);
    });
  });

  it("does not let the app add items or drop an evidence requirement", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      await actAs(db, owner);
      const site = await createSite(db, client);
      const insert = await tryQuery(
        db,
        "insert into public.checklist_items (site_id, template_version, stage_no, key, label) values ($1, 1, 1, 'x.y', 'Sneaky')",
        [site],
      );
      expect(insert.error?.code).toBe("42501");
      const relax = await tryQuery(db, "update public.checklist_items set requires_evidence = false where site_id = $1 and key = 'signoff.written'", [site]);
      expect(relax.error?.code).toBe("42501");
    });
  });

  it("refuses evidence from another client's documents", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      const other = await createClientRow(db);
      await actAs(db, owner);
      const site = await createSite(db, client);
      const { rows } = await db.query(
        "insert into public.documents (client_id, category, path, title) values ($1, 'written_approval', $2, 'Other') returning id",
        [other, `${other}/documents/x.pdf`],
      );
      const res = await tryQuery(db, "update public.checklist_items set evidence_document_id = $2 where site_id = $1 and key = 'signoff.written'", [site, rows[0].id]);
      expect(res.error?.code).toBe("22023");
    });
  });
});

describe.skipIf(!DB_URL)("site alerts", () => {
  it("a site recorded as down raises one critical alert, which resolves when it is back up", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const site = await createSite(db, client);
      await db.query("set local role service_role");
      await db.query("select public.monitor_record_uptime($1, false, 'connection refused')", [site]);
      await db.query("select public.monitor_record_uptime($1, false, 'connection refused')", [site]);
      expect(await openAlerts(db, site)).toEqual([{ rule: "site_down", severity: "critical" }]);

      const { rows } = await db.query("select message, link from public.alerts where entity_ref = $1 and resolved_at is null", [`site:${site}`]);
      expect(rows[0].message).toContain("example.com is down (connection refused)");
      expect(rows[0].link).toMatch(/^\/clients\/site-[0-9a-f]+\/sites$/);

      await db.query("select public.monitor_record_uptime($1, true, null, 99.5)", [site]);
      expect(await openAlerts(db, site)).toEqual([]);
      const s = await db.query("select uptime_status, uptime_pct_30d from public.sites where id = $1", [site]);
      expect(s.rows[0]).toMatchObject({ uptime_status: "up", uptime_pct_30d: "99.50" });
    });
  });

  it("failed deploy, SSL and domain expiry, low PageSpeed and EU-excluded analytics each raise their alert", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const site = await createSite(db, client);
      await db.query(
        `update public.sites set last_deploy_status = 'failure', ssl_expires_at = now() + interval '5 days',
           domain_expires_at = now() + interval '20 days', domain_auto_renew = true, pagespeed_mobile = 72,
           analytics_excludes_eu = true where id = $1`,
        [site],
      );
      expect(await openAlerts(db, site)).toEqual([
        { rule: "analytics_excludes_eu", severity: "warn" },
        { rule: "deploy_failed", severity: "warn" },
        { rule: "domain_expiry", severity: "warn" },
        { rule: "pagespeed_low", severity: "warn" },
        { rule: "ssl_expiry", severity: "critical" },
      ]);

      await db.query(
        `update public.sites set last_deploy_status = 'success', ssl_expires_at = now() + interval '80 days',
           domain_expires_at = now() + interval '300 days', pagespeed_mobile = 96, analytics_excludes_eu = false where id = $1`,
        [site],
      );
      expect(await openAlerts(db, site)).toEqual([]);
    });
  });

  it("domain expiry is critical when auto-renew is off", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const site = await createSite(db, client);
      await db.query("update public.sites set domain_expires_at = now() + interval '25 days', domain_auto_renew = false where id = $1", [site]);
      expect(await openAlerts(db, site)).toEqual([{ rule: "domain_expiry", severity: "critical" }]);
    });
  });

  it("records deploys: production status and commit, and the latest preview", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const { rows } = await db.query("insert into public.sites (client_id, kind) values ($1, 'production') returning id", [client]);
      const site = rows[0].id;
      await db.query("set local role service_role");
      await db.query("select public.monitor_record_deploys($1, $2, $3)", [
        site,
        { id: "p1", url: "https://abc.demo.pages.dev", status: "success", created_on: "2026-12-13T10:00:00Z", branch: "main", commit_message: "Launch" },
        { id: "v1", url: "https://feature.demo.pages.dev", status: "success", created_on: "2026-12-13T11:00:00Z", branch: "feature" },
      ]);
      const s = await db.query("select last_deploy_status, last_deploy_commit, prod_url, preview_url, deploys -> 'preview' ->> 'branch' as branch from public.sites where id = $1", [site]);
      expect(s.rows[0]).toMatchObject({
        last_deploy_status: "success",
        last_deploy_commit: "Launch",
        prod_url: "https://abc.demo.pages.dev",
        preview_url: "https://feature.demo.pages.dev",
        branch: "feature",
      });
    });
  });

  it("only the service role can call the monitor writers", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = await createClientRow(db);
      const site = await createSite(db, client);
      await actAs(db, owner);
      const res = await tryQuery(db, "select public.monitor_record_uptime($1, false, 'fake')", [site]);
      expect(res.error?.code).toBe("42501");
    });
  });

  it("schedules the monitor jobs, which do nothing until Vault is configured", async () => {
    await inRollback(async (db) => {
      const { rows } = await db.query("select jobname, schedule from cron.job where jobname like 'monitor-%' order by jobname");
      expect(rows).toEqual([
        { jobname: "monitor-daily", schedule: "15 4 * * *" },
        { jobname: "monitor-deploys", schedule: "*/10 * * * *" },
        { jobname: "monitor-pagespeed", schedule: "30 4 * * 1" },
        { jobname: "monitor-uptime", schedule: "*/5 * * * *" },
      ]);
      const before = await db.query("select count(*)::int as n from net.http_request_queue");
      await db.query("select private.invoke_job('monitor-uptime')");
      const after = await db.query("select count(*)::int as n from net.http_request_queue");
      expect(after.rows[0].n).toBe(before.rows[0].n);
    });
  });
});
