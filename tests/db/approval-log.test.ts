import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

describe.skipIf(!DB_URL)("approval_log is append-only", () => {
  it("rejects UPDATE and DELETE from a signed-in member", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await actAs(db, partner);

      const insert = await tryQuery(
        db,
        "insert into public.approval_log (action_type, approved_by, result) values ('stage_change', $1, 'ok')",
        [partner],
      );
      expect(insert.error).toBeNull();

      const update = await tryQuery(db, "update public.approval_log set result = 'tampered'");
      expect(update.error?.code).toBe("42501");

      const del = await tryQuery(db, "delete from public.approval_log");
      expect(del.error?.code).toBe("42501");
    });
  });

  it("rejects UPDATE, DELETE and TRUNCATE even from the database owner (trigger)", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      await db.query("insert into public.approval_log (action_type, approved_by) values ('test', $1)", [owner]);

      for (const sql of [
        "update public.approval_log set result = 'tampered'",
        "delete from public.approval_log",
        "truncate public.approval_log",
      ]) {
        const attempt = await tryQuery(db, sql);
        expect(attempt.error?.message, sql).toMatch(/append-only/);
      }
    });
  });

  it("does not let a member log an approval in someone else's name", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      const attempt = await tryQuery(
        db,
        "insert into public.approval_log (action_type, approved_by) values ('test', $1)",
        [owner],
      );
      expect(attempt.error?.code).toBe("42501");
    });
  });
});

describe.skipIf(!DB_URL)("roles", () => {
  it("rejects sign-up from an address that is not invited", async () => {
    await inRollback(async (db) => {
      const attempt = await tryQuery(
        db,
        `insert into auth.users (id, instance_id, aud, role, email)
         values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger@test.invalid')`,
      );
      expect(attempt.error?.message).toMatch(/invite-only/);
    });
  });

  it("hides integrations from the partner and shows them to the owner", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");

      await actAs(db, partner);
      expect((await db.query("select * from public.integrations")).rowCount).toBe(0);

      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: owner, role: "authenticated" })]);
      expect((await db.query("select * from public.integrations")).rowCount).toBeGreaterThan(0);
    });
  });

  it("stops the partner changing package prices, deleting clients or promoting themselves", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await db.query("insert into public.clients (slug, business_name) values ('rls-test-co', 'RLS Test Co')");
      await actAs(db, partner);

      const price = await tryQuery(db, "update public.packages set monthly_cents = 1 where key = 'core'");
      expect(price.rowCount).toBe(0);

      const del = await tryQuery(db, "delete from public.clients where slug = 'rls-test-co'");
      expect(del.rowCount).toBe(0);

      const promote = await tryQuery(db, "update public.profiles set role = 'owner' where id = $1", [partner]);
      expect(promote.error?.message).toMatch(/Only the owner/);
    });
  });
});
