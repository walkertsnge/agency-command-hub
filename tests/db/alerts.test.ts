import { randomBytes } from "node:crypto";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

/** One test per alert rule (spec 6.9). `private.alert_candidates(now)` takes the clock, so time is passed in, not waited for. */

const packageId = async (db: pg.Client, key: string) => (await db.query("select id from public.packages where key = $1", [key])).rows[0].id as string;

async function client(db: pg.Client, fields: Record<string, unknown> = {}) {
  // Page only has no monthly fee, so the direct-debit rule stays out of the way unless a test asks for it.
  const row = { slug: `alert-${randomBytes(4).toString("hex")}`, business_name: "Test Reformas", package_id: await packageId(db, "page_only"), ...fields };
  const keys = Object.keys(row);
  const { rows } = await db.query(
    `insert into public.clients (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(row),
  );
  return rows[0].id as string;
}

type Found = { severity: string; message: string; link: string; entity: string };
/** What the engine would raise at `at`: an SQL expression ("now() + interval '3 days'") or an ISO time with its zone. */
async function found(db: pg.Client, rule: string, at = "now()", clientId: string | null = null): Promise<Found[]> {
  const when = at.startsWith("now()") ? at : `'${at}'::timestamptz`;
  const { rows } = await db.query(
    `select severity::text, message, link, entity from private.alert_candidates(${when}) where rule = $1 and ($2::uuid is null or client_id = $2) order by entity`,
    [rule, clientId],
  );
  return rows;
}

const week = (db: pg.Client, userId: string, monday: string, metric: string, target: number, actual: number) =>
  db.query(
    `insert into public.goals_weekly (week_start, metric, user_id, target, actual) values ($1, $2, $3, $4, $5)
     on conflict (week_start, metric, user_id) do update set target = excluded.target, actual = excluded.actual`,
    [monday, metric, userId, target, actual],
  );

describe.skipIf(!DB_URL)("alert rules", () => {
  it("follow-up: info on the day, warning once overdue, nothing for parked leads", () =>
    inRollback(async (db) => {
      const id = await client(db, { next_action: "Call back", next_action_due: "2027-03-10T00:00:00Z" });
      expect(await found(db, "follow_up_due", "2027-03-09T12:00:00Z", id)).toEqual([]);
      expect(await found(db, "follow_up_due", "2027-03-10T12:00:00Z", id)).toMatchObject([{ severity: "info", message: "Test Reformas: Call back (due today)" }]);
      expect(await found(db, "follow_up_due", "2027-03-11T12:00:00Z", id)).toMatchObject([
        { severity: "warn", message: "Test Reformas: Call back (overdue since 10 Mar)" },
      ]);
      await db.query("update public.clients set stage = 'parked', parked_until = '2027-06-01' where id = $1", [id]);
      expect(await found(db, "follow_up_due", "2027-03-11T12:00:00Z", id)).toEqual([]);
    }));

  it("suggest parking: after three touches, or after ten days", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "contacted" });
      const touch = () => db.query("insert into public.touches (client_id, channel, at) values ($1, 'whatsapp', now())", [id]);
      await touch();
      await touch();
      expect(await found(db, "suggest_parking", "now()", id)).toEqual([]);
      expect(await found(db, "suggest_parking", "now() + interval '10 days 1 hour'", id)).toMatchObject([
        { severity: "warn", message: expect.stringContaining("10 days") },
      ]);
      await touch();
      expect(await found(db, "suggest_parking", "now()", id)).toMatchObject([{ message: expect.stringContaining("3 touches") }]);
    }));

  it("parked lead: on its revisit date", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "parked", parked_until: "2027-05-04" });
      expect(await found(db, "parked_revisit", "2027-05-03T20:00:00Z", id)).toEqual([]);
      expect(await found(db, "parked_revisit", "2027-05-04T06:00:00Z", id)).toHaveLength(1);
    }));

  it("edit request: warning at 36 hours, critical past 48, gone when done", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "live" });
      await db.query(
        "insert into public.edit_requests (client_id, request, channel, received_at) values ($1, 'New opening hours', 'whatsapp', '2027-02-01T09:00:00Z')",
        [id],
      );
      expect(await found(db, "edit_request", "2027-02-02T20:59:00Z", id)).toEqual([]);
      expect(await found(db, "edit_request", "2027-02-02T21:00:00Z", id)).toMatchObject([{ severity: "warn", message: expect.stringContaining("12 h left") }]);
      expect(await found(db, "edit_request", "2027-02-03T12:00:00Z", id)).toMatchObject([{ severity: "critical", message: expect.stringContaining("3 h past") }]);
      await db.query("update public.edit_requests set done_at = now() where client_id = $1", [id]);
      expect(await found(db, "edit_request", "2027-02-03T12:00:00Z", id)).toEqual([]);
    }));

  it("monthly report: info when due, warning three days later, gone once sent", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "live" });
      await db.query("insert into public.monthly_reports (client_id, month, due_on) values ($1, '2027-01-01', '2027-02-03')", [id]);
      expect(await found(db, "monthly_report", "2027-02-02T12:00:00Z", id)).toEqual([]);
      expect(await found(db, "monthly_report", "2027-02-03T12:00:00Z", id)).toMatchObject([
        { severity: "info", message: "Test Reformas: January report is due" },
      ]);
      expect(await found(db, "monthly_report", "2027-02-06T12:00:00Z", id)).toMatchObject([
        { severity: "warn", message: "Test Reformas: January report is 3 days late" },
      ]);
      await db.query("update public.monthly_reports set shared_at = now(), sent_at = now() where client_id = $1", [id]);
      expect(await found(db, "monthly_report", "2027-02-06T12:00:00Z", id)).toEqual([]);
    }));

  it("quarterly review: a week ahead, then overdue", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "live" });
      await db.query("insert into public.quarterly_reviews (client_id, due_on) values ($1, '2027-04-15')", [id]);
      expect(await found(db, "quarterly_review", "2027-04-07T12:00:00Z", id)).toEqual([]);
      expect(await found(db, "quarterly_review", "2027-04-08T12:00:00Z", id)).toMatchObject([{ severity: "info" }]);
      expect(await found(db, "quarterly_review", "2027-04-16T12:00:00Z", id)).toMatchObject([{ severity: "warn" }]);
    }));

  it("deposit unpaid: seven days after Won", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "won", deposit_status: "requested" });
      expect(await found(db, "deposit_unpaid", "now() + interval '6 days'", id)).toEqual([]);
      expect(await found(db, "deposit_unpaid", "now() + interval '7 days 1 minute'", id)).toMatchObject([{ severity: "warn" }]);
      await db.query("update public.clients set deposit_status = 'paid' where id = $1", [id]);
      expect(await found(db, "deposit_unpaid", "now() + interval '7 days 1 minute'", id)).toEqual([]);
    }));

  it("direct debit missing at kickoff, but not for a package without a monthly fee", () =>
    inRollback(async (db) => {
      const core = await client(db, { stage: "won", package_id: await packageId(db, "core") });
      const pageOnly = await client(db, { stage: "building", package_id: await packageId(db, "page_only") });
      expect(await found(db, "mandate_missing", "now()", core)).toEqual([]);
      await db.query("update public.clients set stage = 'building' where id = $1", [core]);
      expect(await found(db, "mandate_missing", "now()", core)).toMatchObject([
        { severity: "warn", message: expect.stringContaining("the build has started") },
      ]);
      expect(await found(db, "mandate_missing", "now()", pageOnly)).toEqual([]);
      await db.query("update public.clients set mandate_status = 'active' where id = $1", [core]);
      expect(await found(db, "mandate_missing", "now()", core)).toEqual([]);
    }));

  it("weekly pace: from Wednesday 18:00 in Madrid, only for metrics behind", () =>
    inRollback(async (db) => {
      const user = await createMember(db, "owner");
      await db.query("update public.plan set start_date = '2027-03-01'");
      await week(db, user, "2027-03-08", "doors", 50, 20);
      await week(db, user, "2027-03-08", "conversations", 10, 6);
      // Wednesday 10 March: 18:00 in Madrid is 17:00 UTC.
      expect(await found(db, "pace_behind", "2027-03-10T16:59:00Z")).toEqual([]);
      const late = await found(db, "pace_behind", "2027-03-10T17:00:00Z");
      expect(late.map((r) => r.message)).toEqual(["Doors behind this week: 20 of 50"]);
      // Before the plan starts nobody is behind.
      await db.query("update public.plan set start_date = '2027-06-01'");
      expect(await found(db, "pace_behind", "2027-03-10T17:00:00Z")).toEqual([]);
    }));

  it("plan gate: within three days with unmet criteria, always quiet (info), and asks to extend once it slips", () =>
    inRollback(async (db) => {
      await db.query("update public.plan set start_date = '2027-03-01'"); // phase 1 ends on day 14, 14 March
      expect(await found(db, "plan_gate", "2027-03-10T12:00:00Z")).toEqual([]);
      expect(await found(db, "plan_gate", "2027-03-11T12:00:00Z")).toMatchObject([
        { severity: "info", entity: "phase:0", message: expect.stringContaining("3 days left") },
      ]);
      // Day 20 is inside phase 2, but phase 1's gate is not met, so that one is still the phase in play.
      expect(await found(db, "plan_gate", "2027-03-20T12:00:00Z")).toMatchObject([
        { severity: "info", entity: "phase:0", message: expect.stringContaining("Extend the phase?") },
      ]);
      await db.query("insert into public.plan_gate_values (gate_key, value) values ('tarifa_plana', 1), ('partnership_agreement', 1)");
      const id = await client(db);
      for (let i = 0; i < 5; i++)
        await db.query("insert into public.sites (client_id, kind, label, prod_url) values ($1, 'demo', $2, 'https://example.com')", [id, `Demo ${i}`]);
      expect(await found(db, "plan_gate", "2027-03-20T12:00:00Z")).toEqual([]);
    }));

  it("no deals: after three full weeks at target volume", () =>
    inRollback(async (db) => {
      const user = await createMember(db, "owner");
      for (const monday of ["2031-03-03", "2031-03-10", "2031-03-17"]) await week(db, user, monday, "doors", 100, 100);
      expect(await found(db, "no_deals", "2031-03-23T12:00:00Z")).toEqual([]);
      expect(await found(db, "no_deals", "2031-03-24T12:00:00Z")).toMatchObject([{ message: expect.stringContaining("the offer or the vertical, not both") }]);
      await week(db, user, "2031-03-10", "deals_closed", 1, 1);
      expect(await found(db, "no_deals", "2031-03-24T12:00:00Z")).toEqual([]);
      await week(db, user, "2031-03-10", "deals_closed", 1, 0);
      await week(db, user, "2031-03-17", "doors", 100, 99);
      expect(await found(db, "no_deals", "2031-03-24T12:00:00Z")).toEqual([]);
    }));

  it("capacity: at eight active clients", () =>
    inRollback(async (db) => {
      const { rows } = await db.query("select count(*)::int as n from public.clients where stage in ('won', 'building', 'live')");
      for (let i = rows[0].n; i < 7; i++) await client(db, { stage: "live" });
      expect(await found(db, "capacity")).toEqual([]);
      await client(db, { stage: "won" });
      expect(await found(db, "capacity")).toMatchObject([{ message: expect.stringContaining("8 active clients. Delivery capacity trigger") }]);
    }));

  it("tax filings: ten days before each window, until it closes", () =>
    inRollback(async (db) => {
      const at = async (iso: string) => (await found(db, "tax_filing", iso)).map((r) => [r.severity, r.message]);
      expect(await at("2027-03-21T12:00:00Z")).toEqual([]);
      expect(await at("2027-03-22T12:00:00Z")).toEqual([["info", "Modelo 303 and 130 for Q1 2027: window opens 1 Apr, file by 20 Apr"]]);
      expect(await at("2027-04-20T12:00:00Z")).toEqual([["warn", "Modelo 303 and 130 for Q1 2027: file by 20 Apr"]]);
      expect(await at("2027-04-21T12:00:00Z")).toEqual([]);
      expect(await at("2027-07-05T12:00:00Z")).toEqual([["warn", "Modelo 303 and 130 for Q2 2027: file by 20 Jul"]]);
      expect(await at("2027-10-05T12:00:00Z")).toEqual([["warn", "Modelo 303 and 130 for Q3 2027: file by 20 Oct"]]);
      // The fourth quarter is filed in January, and its reminder starts in the old year.
      expect(await at("2027-12-22T12:00:00Z")).toEqual([["info", "Modelo 303 and 130 for Q4 2027: window opens 1 Jan, file by 30 Jan"]]);
      expect(await at("2028-01-30T12:00:00Z")).toEqual([["warn", "Modelo 303 and 130 for Q4 2027: file by 30 Jan"]]);
      expect(await at("2028-01-31T12:00:00Z")).toEqual([]);
    }));

  it("Kit Digital: once a month, in its first week", () =>
    inRollback(async (db) => {
      expect(await found(db, "kit_digital", "2027-05-07T12:00:00Z")).toMatchObject([{ entity: "month:2027-05" }]);
      expect(await found(db, "kit_digital", "2027-05-08T12:00:00Z")).toEqual([]);
    }));

  it("site rules: down, deploy failed, SSL within 21 days, domain within 30, PageSpeed under 85", () =>
    inRollback(async (db) => {
      const id = await client(db, { stage: "live" });
      const { rows } = await db.query(
        "insert into public.sites (client_id, kind, prod_url, status) values ($1, 'production', 'https://example.com', 'active') returning id",
        [id],
      );
      const rules = ["deploy_failed", "domain_expiry", "pagespeed_low", "site_down", "ssl_expiry"];
      const open = async () =>
        (await db.query("select rule from public.alerts where client_id = $1 and resolved_at is null and rule = any($2) order by rule", [id, rules])).rows.map(
          (r) => r.rule,
        );
      const set = (sql: string) => db.query(`update public.sites set ${sql} where id = $1`, [rows[0].id]);
      await set("ssl_expires_at = current_date + 60, domain_expires_at = current_date + 60, pagespeed_mobile = 95");
      expect(await open()).toEqual([]);
      await set(
        "uptime_status = 'down', last_deploy_status = 'failure', ssl_expires_at = current_date + 20, domain_expires_at = current_date + 29, pagespeed_mobile = 84",
      );
      expect(await open()).toEqual(rules);
      await set("uptime_status = 'up', last_deploy_status = 'success', ssl_expires_at = current_date + 60, domain_expires_at = current_date + 60, pagespeed_mobile = 95");
      expect(await open()).toEqual([]);
    }));
});

describe.skipIf(!DB_URL)("alert engine", () => {
  const openAlerts = async (db: pg.Client, id: string) =>
    (await db.query("select id, severity::text, snoozed_until from public.alerts where client_id = $1 and rule = 'edit_request' and resolved_at is null", [id]))
      .rows;
  const evaluate = async (db: pg.Client, at: string) => {
    await db.query("reset role");
    await db.query(`select private.evaluate_alerts('${at}'::timestamptz)`);
  };
  async function withRequest(db: pg.Client) {
    const id = await client(db, { stage: "live" });
    // These tests move the clock by hand, so the on-write run (which uses the real one) is off.
    await db.query("alter table public.edit_requests disable trigger edit_requests_evaluate");
    await db.query("insert into public.edit_requests (client_id, request, channel, received_at) values ($1, 'New hours', 'phone', '2027-02-01T09:00:00Z')", [id]);
    return id;
  }

  it("raises once however often it runs, and closes by itself when the cause is gone", () =>
    inRollback(async (db) => {
      const id = await withRequest(db);
      await evaluate(db, "2027-02-02T22:00:00Z");
      await evaluate(db, "2027-02-02T22:10:00Z");
      expect(await openAlerts(db, id)).toHaveLength(1);
      await db.query("update public.edit_requests set done_at = now() where client_id = $1", [id]);
      await evaluate(db, "2027-02-02T22:20:00Z");
      expect(await openAlerts(db, id)).toHaveLength(0);
    }));

  it("stays closed after a person resolves it, until it gets more serious", () =>
    inRollback(async (db) => {
      const id = await withRequest(db);
      const user = await createMember(db, "partner");
      await evaluate(db, "2027-02-02T22:00:00Z");
      const [alert] = await openAlerts(db, id);
      await actAs(db, user);
      expect((await db.query("select public.alert_resolve($1) as ok", [alert.id])).rows[0].ok).toBe(true);
      await evaluate(db, "2027-02-02T22:10:00Z");
      expect(await openAlerts(db, id)).toHaveLength(0);
      await evaluate(db, "2027-02-03T10:00:00Z");
      expect(await openAlerts(db, id)).toMatchObject([{ severity: "critical" }]);
    }));

  it("comes back from a snooze when it gets more serious", () =>
    inRollback(async (db) => {
      const id = await withRequest(db);
      const user = await createMember(db, "partner");
      await evaluate(db, "2027-02-02T22:00:00Z");
      const [alert] = await openAlerts(db, id);
      await actAs(db, user);
      await db.query("select public.alert_snooze($1, now() + interval '1 day')", [alert.id]);
      expect((await tryQuery(db, "select public.alert_snooze($1, now() + interval '90 days')", [alert.id])).error).not.toBeNull();
      await evaluate(db, "2027-02-02T22:10:00Z");
      expect((await openAlerts(db, id))[0].snoozed_until).not.toBeNull();
      await evaluate(db, "2027-02-03T10:00:00Z");
      expect((await openAlerts(db, id))[0]).toMatchObject({ severity: "critical", snoozed_until: null });
    }));

  it("runs on relevant writes, and nobody can write alerts directly", () =>
    inRollback(async (db) => {
      const user = await createMember(db, "partner");
      await actAs(db, user);
      const id = await client(db, { stage: "lead", next_action: "Call", next_action_due: new Date(Date.now() - 3 * 86_400_000).toISOString() });
      const { rows } = await db.query("select severity::text from public.alerts where client_id = $1 and rule = 'follow_up_due' and resolved_at is null", [id]);
      expect(rows).toEqual([{ severity: "warn" }]);
      expect((await db.query("update public.alerts set message = 'x'")).rowCount).toBe(0);
      expect((await tryQuery(db, "insert into public.alerts (rule, severity, dedupe_key, message) values ('x', 'info', 'x', 'x')")).error).not.toBeNull();
      expect((await tryQuery(db, "select public.alert_resolve(gen_random_uuid())")).error).toBeNull();
      await db.query("reset role");
      await db.query("set local role anon");
      expect((await tryQuery(db, "select public.alert_resolve(gen_random_uuid())")).error).not.toBeNull();
    }));
});
