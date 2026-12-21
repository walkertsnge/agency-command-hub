import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript module shared with the backup script
import { buildBackupSql } from "../../scripts/backup-sql.mjs";
import { createMember, DB_URL, inRollback, tryQuery } from "./helpers";

describe.skipIf(!DB_URL)("backup and restore", () => {
  it("a backup puts every row back as it was, and the approval log keeps its history", async (ctx) => {
    await inRollback(async (db) => {
      if ((await tryQuery(db, "set local session_replication_role = replica; set local session_replication_role = origin")).error) return ctx.skip();
      const owner = await createMember(db, "owner");
      const client = (await db.query("insert into public.clients (slug, business_name) values ('backup-test', 'Backup Test') returning id")).rows[0].id;
      await db.query("insert into public.approval_log (action_type, client_id, approved_by, result) values ('test', $1, $2, 'ok')", [client, owner]);
      const before = (await db.query("select (select count(*)::int from public.activity) a, (select count(*)::int from public.alerts) al, (select count(*)::int from public.approval_log) l")).rows[0];

      const { sql, counts } = await buildBackupSql(db);
      expect(counts.clients).toBeGreaterThanOrEqual(1);

      // Something goes wrong after the backup: a client is renamed and a new one appears.
      await db.query("update public.clients set business_name = 'Changed' where id = $1", [client]);
      await db.query("insert into public.clients (slug, business_name) values ('after-backup', 'After')");

      await db.query(sql);
      const c = (await db.query("select business_name from public.clients where slug in ('backup-test', 'after-backup') order by slug")).rows;
      expect(c).toEqual([{ business_name: "Backup Test" }]);
      // No trigger fired during the restore (no extra timeline rows or alerts), and the log was not cleared.
      const after = (await db.query("select (select count(*)::int from public.activity) a, (select count(*)::int from public.alerts) al, (select count(*)::int from public.approval_log) l")).rows[0];
      expect(after).toEqual(before);
      expect((await db.query("select role from public.profiles where id = $1", [owner])).rows[0].role).toBe("owner");
    });
  });
});
