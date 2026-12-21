import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

describe.skipIf(!DB_URL)("sites library", () => {
  it("new builds get a phase, archiving stops monitoring, and going live moves builds in progress", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const client = (await db.query("insert into public.clients (slug, business_name) values ('library-test', 'Library Test') returning id")).rows[0].id;
      await actAs(db, owner);

      const demo = (await db.query("insert into public.sites (client_id, kind) values ($1, 'demo') returning id, phase, status", [client])).rows[0];
      expect([demo.phase, demo.status]).toEqual(["demo", "active"]);
      const prod = (await db.query("insert into public.sites (client_id, kind) values ($1, 'production') returning id, phase", [client])).rows[0];
      expect(prod.phase).toBe("building");
      const concept = (await db.query("insert into public.sites (client_id, kind, phase, design_url) values ($1, 'demo', 'design', 'https://framer.com/projects/x') returning phase", [client])).rows[0];
      expect(concept.phase).toBe("design");

      await db.query("update public.sites set phase = 'archived' where id = $1", [demo.id]);
      expect((await db.query("select status from public.sites where id = $1", [demo.id])).rows[0].status).toBe("archived");
      await db.query("update public.sites set phase = 'demo' where id = $1", [demo.id]);
      expect((await db.query("select status from public.sites where id = $1", [demo.id])).rows[0].status).toBe("active");

      expect((await tryQuery(db, "update public.sites set phase = 'finished' where id = $1", [demo.id])).error?.code).toBe("23514");
      expect((await tryQuery(db, "update public.sites set design_url = 'javascript:alert(1)' where id = $1", [demo.id])).error?.code).toBe("23514");

      await db.query("reset role");
      await db.query("update public.clients set stage = 'live', package_id = (select id from public.packages limit 1) where id = $1", [client]);
      const phases = (await db.query("select kind, phase from public.sites where client_id = $1 order by kind, phase", [client])).rows;
      expect(phases).toEqual([
        { kind: "demo", phase: "demo" },
        { kind: "demo", phase: "design" },
        { kind: "production", phase: "live" },
      ]);
    });
  });

  it("worked_at moves with work on the build, not with the monitor", async () => {
    await inRollback(async (db) => {
      const client = (await db.query("insert into public.clients (slug, business_name) values ('worked-test', 'Worked Test') returning id")).rows[0].id;
      const site = (await db.query("insert into public.sites (client_id, kind) values ($1, 'production') returning id", [client])).rows[0].id;
      const at = async () => (await db.query("select worked_at::text as t from public.sites where id = $1", [site])).rows[0].t as string;
      await db.query("update public.sites set worked_at = '2026-01-01' where id = $1", [site]);
      const start = await at();

      await db.query("update public.sites set uptime_status = 'up', uptime_checked_at = now() where id = $1", [site]);
      expect(await at()).toBe(start);
      // The deploy monitor writes prod_url back unchanged.
      await db.query("update public.sites set prod_url = coalesce(prod_url, null) where id = $1", [site]);
      expect(await at()).toBe(start);

      await db.query("update public.sites set label = 'Main site' where id = $1", [site]);
      expect(await at()).not.toBe(start);

      await db.query("update public.sites set worked_at = '2026-01-01' where id = $1", [site]);
      const item = (await db.query("select id from public.checklist_items where site_id = $1 and requires_evidence = false and key <> 'launch.domain' order by sort limit 1", [site])).rows[0]?.id;
      if (item) {
        await db.query("update public.checklist_items set done = true where id = $1", [item]);
        expect(await at()).not.toBe(start);
      }
    });
  });

  it("both members add and edit templates; only the owner deletes them", async () => {
    await inRollback(async (db) => {
      const owner = await createMember(db, "owner");
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      const t = (
        await db.query(
          "insert into public.templates (name, url, verticals, styles, pages) values ('Coastal', 'https://framer.com/t/coastal', '{villa_rental}', '{premium}', '{Gallery,Booking}') returning id, created_by",
        )
      ).rows[0];
      expect(t.created_by).toBe(partner);
      await db.query("update public.templates set active = false where id = $1", [t.id]);
      expect((await tryQuery(db, "insert into public.templates (name, verticals) values ('Bad', '{bakery}')")).error?.code).toBe("23514");
      expect((await db.query("delete from public.templates where id = $1", [t.id])).rowCount).toBe(0);

      await db.query("reset role");
      await actAs(db, owner);
      const client = (await db.query("select id from public.clients limit 1")).rows[0]?.id;
      if (client) {
        const site = (await db.query("insert into public.sites (client_id, kind, template_id) values ($1, 'demo', $2) returning id", [client, t.id])).rows[0];
        expect((await db.query("delete from public.templates where id = $1", [t.id])).rowCount).toBe(1);
        // The build keeps going without it.
        expect((await db.query("select template_id from public.sites where id = $1", [site.id])).rows[0].template_id).toBeNull();
      }
    });
  });
});
