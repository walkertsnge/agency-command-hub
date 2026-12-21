import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { DB_URL, inRollback, tryQuery } from "./helpers";

const seed = fs.readFileSync("supabase/seed.sql", "utf8");

describe.skipIf(!DB_URL)("seed", () => {
  it("holds the reference data, adds no business records, and changes nothing on a second run", async () => {
    await inRollback(async (db) => {
      const snapshot = async () =>
        (await db.query(`select
          (select jsonb_agg(to_jsonb(p) - 'updated_at' - 'id' order by key) from public.packages p) as packages,
          (select count(*)::int from public.ranks) as ranks,
          (select count(*)::int from public.checklist_templates where active) as templates,
          (select count(*)::int from public.integrations) as integrations,
          (select targets -> 'weekly' from public.plan) as weekly,
          (select count(*)::int from public.clients) + (select count(*)::int from public.payments) as business`)).rows[0];

      await db.query("update public.packages set build_cents = 123400 where key = 'core'"); // an owner's edit
      await db.query("delete from public.integrations where kind = 'github'"); // something missing
      await db.query(seed);
      const once = await snapshot();
      await db.query(seed);
      expect(await snapshot()).toEqual(once);

      const keys = once.packages.map((p: { key: string }) => p.key);
      expect(keys).toEqual(["core", "growth", "launch", "no_upfront", "page_care", "page_only"]);
      expect(once.packages.find((p: { key: string }) => p.key === "core").build_cents).toBe(123400);
      expect(once).toMatchObject({ ranks: 28, templates: 1, integrations: 7, weekly: { doors: 100 } });
    });
  });

  it("builds the reference data on an empty database", async (ctx) => {
    await inRollback(async (db) => {
      // Only possible on a database without business records (CI's fresh stack): skipped elsewhere.
      const emptied = await tryQuery(db, "delete from public.ranks; delete from public.packages; delete from public.checklist_templates; delete from public.plan");
      if (emptied.error) return ctx.skip();
      await db.query(seed);
      const r = (await db.query(`select (select count(*)::int from public.packages) p, (select count(*)::int from public.ranks) r,
        (select count(*)::int from public.checklist_templates) t, (select jsonb_array_length(phases) from public.plan) ph`)).rows[0];
      expect(r).toEqual({ p: 6, r: 28, t: 1, ph: 3 });
    });
  });
});
