import { describe, expect, it } from "vitest";
import type pg from "pg";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

/** Owners that exist outside the test (a real database). Inside the rollback they are set aside. */
async function setAsideOtherOwners(db: pg.Client) {
  await db.query("alter table public.profiles disable trigger profiles_guard_role");
  await db.query("update public.profiles set removed_at = now() where role = 'owner' and removed_at is null");
  await db.query("alter table public.profiles enable trigger profiles_guard_role");
}

describe.skipIf(!DB_URL)("team management", () => {
  it("the owner invites, changes roles and removes; history stays", async () => {
    await inRollback(async (db) => {
      await setAsideOtherOwners(db);
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");
      await db.query("insert into public.touches (client_id, channel, note, by) select id, 'other', 'hi', $1 from public.clients limit 1", [partner]);
      await actAs(db, owner);

      const invited = await db.query("select public.invite_member(' New.Person@Test.invalid ', 'partner') as r");
      expect(invited.rows[0].r).toBe("invited");
      const invite = await db.query("select email, role from public.allowed_emails where email = 'new.person@test.invalid'");
      expect(invite.rows[0].role).toBe("partner");

      expect((await tryQuery(db, "select public.invite_member('not an email', 'partner')")).error?.code).toBe("22023");

      await db.query("select public.set_member_role($1, 'owner')", [partner]);
      expect((await db.query("select role from public.profiles where id = $1", [partner])).rows[0].role).toBe("owner");
      await db.query("select public.set_member_role($1, 'partner')", [partner]);

      await db.query("select public.remove_member($1)", [partner]);
      const gone = await db.query("select removed_at from public.profiles where id = $1", [partner]);
      expect(gone.rows[0].removed_at).not.toBeNull();

      // Back again with the same profile, so their history still points at them.
      expect((await db.query("select public.invite_member(email, 'partner') as r from public.profiles where id = $1", [partner])).rows[0].r).toBe("restored");
      expect((await db.query("select removed_at from public.profiles where id = $1", [partner])).rows[0].removed_at).toBeNull();
    });
  });

  it("a removed member loses access but can still see their own profile", async () => {
    await inRollback(async (db) => {
      await setAsideOtherOwners(db);
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");
      await actAs(db, owner);
      await db.query("select public.remove_member($1)", [partner]);
      await db.query("reset role");
      await actAs(db, partner);

      expect((await db.query("select private.is_member() as m")).rows[0].m).toBe(false);
      expect((await db.query("select count(*)::int as n from public.clients")).rows[0].n).toBe(0);
      const own = await db.query("select id from public.profiles");
      expect(own.rows.map((r) => r.id)).toEqual([partner]);
      expect((await tryQuery(db, "update public.profiles set removed_at = null where id = $1", [partner])).error?.code).toBe("42501");
    });
  });

  it("a partner cannot invite, change roles or remove", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      for (const [sql, params] of [
        ["select public.invite_member('x@test.invalid', 'owner')", []],
        ["select public.set_member_role($1, 'owner')", [partner]],
        ["select public.remove_member($1)", [owner]],
        ["update public.profiles set role = 'owner' where id = $1", [partner]],
      ] as const) {
        expect((await tryQuery(db, sql, [...params])).error?.code, sql).toBe("42501");
      }
    });
  });

  it("never leaves the hub without an owner, and the owner cannot remove themselves", async () => {
    await inRollback(async (db) => {
      await setAsideOtherOwners(db);
      const owner = await createMember(db, "owner");
      const second = await createMember(db, "partner");
      await actAs(db, owner);
      expect((await tryQuery(db, "select public.remove_member($1)", [owner])).error?.message).toMatch(/yourself/);
      expect((await tryQuery(db, "select public.set_member_role($1, 'partner')", [owner])).error?.message).toMatch(/at least one owner/);

      await db.query("select public.set_member_role($1, 'owner')", [second]);
      expect((await tryQuery(db, "select public.set_member_role($1, 'partner')", [owner])).error).toBeNull();
    });
  });
});

describe.skipIf(!DB_URL)("error log", () => {
  it("groups repeats, hides tokens and query strings, and is readable by members only", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await db.query("set local role anon");
      const token = "a".repeat(64);
      await db.query("select public.log_app_error('browser', $1, 'Failed to load 123')", [`/intake/${token}?step=2`]);
      await db.query("select public.log_app_error('browser', $1, 'Failed to load 456')", [`/intake/${token}`]);
      expect((await tryQuery(db, "select * from public.app_errors")).rowCount).toBe(0);
      expect((await tryQuery(db, "insert into public.app_errors (fingerprint, source, message) values ('x', 'server', 'x')")).error?.code).toBe("42501");

      await db.query("reset role");
      await actAs(db, partner);
      const rows = await db.query("select path, count, message, user_id from public.app_errors where path like '/intake/%'");
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0]).toMatchObject({ path: "/intake/[token]", count: 2, user_id: null });
      expect(rows.rows[0].message).not.toContain(token);

      // Resolving is allowed; rewriting the message is not.
      expect((await tryQuery(db, "update public.app_errors set resolved_at = now(), resolved_by = $1", [partner])).error).toBeNull();
      expect((await tryQuery(db, "update public.app_errors set message = 'x'")).error?.code).toBe("42501");
      expect((await tryQuery(db, "delete from public.app_errors")).rowCount).toBe(0);
    });
  });

  it("stops recording after 200 errors in an hour", async () => {
    await inRollback(async (db) => {
      await db.query("select public.log_app_error('server', '/p' || g, 'boom ' || g) from generate_series(1, 230) g");
      expect((await db.query("select count(*)::int as n from public.app_errors where last_seen_at > now() - interval '1 hour'")).rows[0].n).toBe(200);
    });
  });
});

describe.skipIf(!DB_URL)("health summary", () => {
  it("is for members only and reports what the database knows", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await db.query("insert into public.job_runs (job, ok, finished_at) values ('monitor-uptime', false, now())");
      await db.query("select public.monitor_record_health('worker', '{\"requests\": 12}')");
      await db.query("set local role anon");
      expect((await tryQuery(db, "select public.health_summary()")).error).not.toBeNull();
      await db.query("reset role");
      await actAs(db, partner);
      const h = (await db.query("select public.health_summary() as h")).rows[0].h;
      expect(h.function_failures_today).toBeGreaterThanOrEqual(1);
      expect(h.database_bytes).toBeGreaterThan(0);
      expect(h.metrics.worker.requests).toBe(12);
      expect(Array.isArray(h.jobs)).toBe(true);
      expect((await tryQuery(db, "select public.monitor_record_health('x', '{}')")).error?.code).toBe("42501");
    });
  });
});
