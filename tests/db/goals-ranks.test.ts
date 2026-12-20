import { randomBytes } from "node:crypto";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

async function client(db: pg.Client, packageKey = "core", stage = "live") {
  const { rows } = await db.query(
    `insert into public.clients (slug, business_name, stage, package_id) values ($1, 'Test Reformas', $2, (select id from public.packages where key = $3)) returning id`,
    [`goal-${randomBytes(4).toString("hex")}`, stage, packageKey],
  );
  return rows[0].id as string;
}
const THIS_WEEK = "date_trunc('week', (now() at time zone 'Europe/Madrid'))::date";

describe.skipIf(!DB_URL)("ranks", () => {
  it("has 28 ranks that only go up, from €99 to €25,000", () =>
    inRollback(async (db) => {
      const { rows } = await db.query("select position, name, level, mrr_cents::int as cents from public.ranks order by position");
      expect(rows).toHaveLength(28);
      expect(rows[0]).toEqual({ position: 1, name: "Bronze", level: 1, cents: 9_900 });
      expect(rows[8]).toEqual({ position: 9, name: "Gold", level: 3, cents: 134_000 });
      expect(rows[27]).toEqual({ position: 28, name: "The Chosen Ones", level: null, cents: 2_500_000 });
      for (let i = 1; i < rows.length; i++) expect(rows[i].cents).toBeGreaterThan(rows[i - 1].cents);
    }));

  it("records each move up and down when subscriptions change", () =>
    inRollback(async (db) => {
      await db.query("delete from public.subscriptions");
      await db.query("delete from public.rank_history");
      const id = await client(db);
      const add = (cents: number) =>
        db.query("insert into public.subscriptions (client_id, stripe_subscription_id, status, monthly_cents) values ($1, $2, 'active', $3) returning id", [
          id,
          `sub_${randomBytes(6).toString("hex")}`,
          cents,
        ]);
      await add(9_900);
      const second = (await add(34_900)).rows[0].id;
      await add(100); // still Silver 1: no new entry
      await db.query("update public.subscriptions set status = 'canceled' where id = $1", [second]);
      const { rows } = await db.query("select previous, position from public.rank_history order by at");
      expect(rows).toEqual([
        { previous: 0, position: 1 },
        { previous: 1, position: 4 },
        { previous: 4, position: 1 },
      ]);
      const moves = await db.query("select payload ->> 'name' as name from public.activity where kind = 'rank_down'");
      expect(moves.rows).toContainEqual({ name: "Bronze" });
    }));

  it("cannot be edited by hand, and only the owner can change the ladder", () =>
    inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      expect((await tryQuery(db, "insert into public.rank_history (position, previous, mrr_cents) values (28, 0, 1)")).error).not.toBeNull();
      expect((await db.query("update public.ranks set mrr_cents = 1 where position = 28")).rowCount).toBe(0);
    }));
});

describe.skipIf(!DB_URL)("goals", () => {
  it("shares the team's weekly targets between partners and counts each one's own work", () =>
    inRollback(async (db) => {
      await db.query(`delete from public.goals_weekly where week_start = ${THIS_WEEK}`);
      const a = await createMember(db, "owner");
      const b = await createMember(db, "partner");
      const people = (await db.query("select count(*)::int as n from public.profiles")).rows[0].n;
      await db.query("update public.plan set targets = jsonb_set(targets, '{weekly,sitdowns}', '7')");
      await actAs(db, a);
      await db.query("select public.goals_open()");
      expect((await db.query("select public.goal_add('doors', 1) as n")).rows[0].n).toBe(1);
      expect((await db.query("select public.goal_add('doors', 10) as n")).rows[0].n).toBe(11);
      expect((await db.query("select public.goal_add('doors', -50) as n")).rows[0].n).toBe(0);
      await actAs(db, b);
      await db.query("select public.goal_add('doors', 3)");
      const { rows } = await db.query(
        `select metric, sum(target)::int as target, sum(actual)::int as actual, count(*)::int as n from public.goals_weekly where week_start = ${THIS_WEEK} group by metric order by metric`,
      );
      expect(rows.find((r) => r.metric === "doors")).toEqual({ metric: "doors", target: 100, actual: 3, n: people });
      expect(rows.find((r) => r.metric === "sitdowns")).toMatchObject({ target: 7, n: people });
      expect((await tryQuery(db, "select public.goal_add('doors', 5000)")).error).not.toBeNull();
    }));

  it("new targets from Settings are shared out for the running week, by the owner only", () =>
    inRollback(async (db) => {
      const a = await createMember(db, "owner");
      const b = await createMember(db, "partner");
      const set = "select public.goals_set_targets('{\"doors\": 61}', '[\"Walk\"]')";
      await actAs(db, b);
      expect((await tryQuery(db, set)).error).not.toBeNull();
      await db.query("select public.goal_add('doors', 4)");
      await actAs(db, a);
      await db.query(set);
      const { rows } = await db.query(`select sum(target)::int as target, sum(actual) filter (where user_id = $1)::int as mine from public.goals_weekly where week_start = ${THIS_WEEK} and metric = 'doors'`, [b]);
      expect(rows).toEqual([{ target: 61, mine: 4 }]);
      const plan = await db.query("select targets -> 'weekly' ->> 'sitdowns' as kept, targets -> 'daily_defaults' as daily from public.plan");
      expect(plan.rows[0]).toEqual({ kept: "8", daily: ["Walk"] });
    }));

  it("gives each partner the daily goals once; a removed goal stays removed", () =>
    inRollback(async (db) => {
      const a = await createMember(db, "partner");
      const b = await createMember(db, "owner");
      await actAs(db, a);
      await db.query("select public.goals_open()");
      const mine = () => db.query("select id from public.goals_daily where user_id = $1", [a]);
      const before = (await mine()).rowCount!;
      expect(before).toBeGreaterThan(0);
      await db.query("delete from public.goals_daily where id = $1", [(await mine()).rows[0].id]);
      await db.query("select public.goals_open()");
      expect((await mine()).rowCount).toBe(before - 1);
      expect((await db.query("delete from public.goals_daily where user_id = $1", [b])).rowCount).toBe(0);
    }));

  it("counts gate criteria from rows and takes the rest by hand", () =>
    inRollback(async (db) => {
      const a = await createMember(db, "partner");
      await db.query("delete from public.plan_gate_values");
      await actAs(db, a);
      const gate = async (key: string) => (await db.query("select value::int, met from public.plan_gates() where gate_key = $1", [key])).rows[0];
      expect(await gate("tarifa_plana")).toEqual({ value: null, met: false });
      await db.query("insert into public.plan_gate_values (gate_key, value, updated_by) values ('tarifa_plana', 1, $1)", [a]);
      expect(await gate("tarifa_plana")).toEqual({ value: 1, met: true });
      const before = (await gate("clients")).value;
      await client(db, "core", "won");
      expect((await gate("clients")).value).toBe(before + 1);
    }));
});

describe.skipIf(!DB_URL)("retainer", () => {
  it("opens last month's report and the quarterly review for full-service clients only", () =>
    inRollback(async (db) => {
      const core = await client(db, "core");
      const care = await client(db, "page_care");
      await db.query("update public.clients set stage_changed_at = '2027-01-10T10:00:00Z' where id = any($1)", [[core, care]]);
      await db.query(
        "insert into public.edit_requests (client_id, request, channel, received_at, done_at) values ($1, 'New menu photo', 'whatsapp', '2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z')",
        [core],
      );
      await db.query("select private.open_retainer_work('2027-02-01T04:00:00Z')");
      await db.query("select private.open_retainer_work('2027-02-01T05:00:00Z')");
      const reports = await db.query(
        "select client_id, month::text, due_on::text, work_done, shared_at from public.monthly_reports where client_id = any($1)",
        [[core, care]],
      );
      expect(reports.rows).toEqual([{ client_id: core, month: "2027-01-01", due_on: "2027-02-03", work_done: "- New menu photo", shared_at: null }]);
      const reviews = await db.query("select client_id, due_on::text from public.quarterly_reviews where client_id = any($1)", [[core, care]]);
      expect(reviews.rows).toEqual([{ client_id: core, due_on: "2027-04-10" }]);
    }));

  it("a report is public only once shared, and is locked and logged once sent", () =>
    inRollback(async (db) => {
      const user = await createMember(db, "partner");
      const id = await client(db, "core");
      await actAs(db, user);
      const { rows } = await db.query(
        "insert into public.monthly_reports (client_id, month, due_on, suggestion) values ($1, '2027-01-01', '2027-02-03', 'Add prices') returning id, token",
        [id],
      );
      const asAnon = async () => {
        await db.query("reset role");
        await db.query("set local role anon");
        const r = (await db.query("select public.report_get($1) as r", [rows[0].token])).rows[0].r;
        await db.query("reset role");
        await actAs(db, user);
        return r;
      };
      const update = (sql: string) => tryQuery(db, `update public.monthly_reports set ${sql} where id = $1`, [rows[0].id]);
      expect(await asAnon()).toBeNull();
      expect((await update("sent_at = now()")).error).not.toBeNull();
      expect((await update("shared_at = now(), sent_at = now()")).error).toBeNull();
      expect(await asAnon()).toMatchObject({ business_name: "Test Reformas", suggestion: "Add prices" });
      expect((await update("suggestion = 'Other'")).error?.message).toContain("report_locked");
      expect((await update("owner_reported_enquiries = 4")).error).toBeNull();
      const log = await db.query("select action_type, approved_by from public.approval_log where client_id = $1", [id]);
      expect(log.rows).toEqual([{ action_type: "report_sent", approved_by: user }]);
    }));

  it("a quarterly review closes only with every point checked", () =>
    inRollback(async (db) => {
      const id = await client(db, "core");
      await db.query("insert into public.quarterly_reviews (client_id, due_on) values ($1, '2027-04-10')", [id]);
      expect((await tryQuery(db, "update public.quarterly_reviews set done_at = now() where client_id = $1", [id])).error).not.toBeNull();
      await db.query(
        "update public.quarterly_reviews set tier_checked = true, referrals_asked = true, domain_checked = true, done_at = now() where client_id = $1",
        [id],
      );
    }));
});

describe.skipIf(!DB_URL)("digest", () => {
  it("is claimed once a day per person, respects the switches, and is closed to members", () =>
    inRollback(async (db) => {
      await db.query("update public.profiles set digest_enabled = false");
      const a = await createMember(db, "owner");
      const claim = async () => (await db.query("select public.digest_claim() as c")).rows[0].c as { id: string }[];
      await db.query("update public.app_settings set digest_enabled = false");
      expect(await claim()).toEqual([]);
      await db.query("update public.app_settings set digest_enabled = true");
      expect((await claim()).map((p) => p.id)).toEqual([a]);
      expect(await claim()).toEqual([]);
      await db.query("select public.digest_release($1)", [a]);
      expect(await claim()).toHaveLength(1);
      const { rows } = await db.query("select public.digest_content() as c");
      expect(rows[0].c).toMatchObject({ alerts: expect.any(Array), next_steps: expect.any(Array) });
      await actAs(db, a);
      expect((await tryQuery(db, "select public.digest_content()")).error).not.toBeNull();
    }));
});
