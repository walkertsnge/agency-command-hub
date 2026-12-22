import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

const add = async (db: pg.Client, slug: string) =>
  (await db.query("insert into public.clients (slug, business_name) values ($1, 'Delete Test Co') returning id", [slug])).rows[0].id as string;
const remove = async (db: pg.Client, id: string) => (await db.query("select public.delete_client($1) as r", [id])).rows[0].r as string;

describe.skipIf(!DB_URL)("delete_client", () => {
  it("lets the owner delete a prospect, keeps the approval log and records the removal", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const id = await add(db, "delete-owner");
      await db.query("insert into public.contacts (client_id, name) values ($1, 'Ana')", [id]);
      await db.query("insert into public.approval_log (action_type, client_id, approved_by, result) values ('stage_lost', $1, $2, 'done')", [id, owner]);
      await actAs(db, owner);
      expect(await remove(db, id)).toBe("deleted");
      expect((await db.query("select 1 from public.clients where id = $1", [id])).rowCount).toBe(0);
      expect((await db.query("select 1 from public.contacts where client_id = $1", [id])).rowCount).toBe(0);
      const log = await db.query("select action_type, client_id, result, approved from public.approval_log where approved_by = $1 order by action_type", [owner]);
      expect(log.rows).toEqual([
        { action_type: "client_deleted", client_id: null, result: "done", approved: { business_name: "Delete Test Co", stage: "lead" } },
        { action_type: "stage_lost", client_id: null, result: "done", approved: null },
      ]);
      expect(await remove(db, id)).toBe("not_found");
    });
  });

  it("refuses the partner", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      const id = await add(db, "delete-partner");
      await actAs(db, partner);
      expect((await tryQuery(db, "select public.delete_client($1)", [id])).error?.code).toBe("42501");
      expect((await db.query("select 1 from public.clients where id = $1", [id])).rowCount).toBe(1);
    });
  });

  it("keeps a client with a payment", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const id = await add(db, "delete-paid");
      await actAs(db, owner);
      await db.query("insert into public.payments (client_id, source, kind, amount_cents, iva_cents, paid_at) values ($1, 'manual', 'deposit', 74500, 15645, now())", [id]);
      expect(await remove(db, id)).toBe("has_money");
      expect((await db.query("select 1 from public.clients where id = $1", [id])).rowCount).toBe(1);
    });
  });

  it("does not let anyone unlink a log entry from a client that still exists", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const id = await add(db, "delete-unlink");
      await db.query("insert into public.approval_log (action_type, client_id, approved_by) values ('test', $1, $2)", [id, owner]);
      const attempt = await tryQuery(db, "update public.approval_log set client_id = null where client_id = $1", [id]);
      expect(attempt.error?.message).toMatch(/append-only/);
    });
  });
});
