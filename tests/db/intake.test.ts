import { randomBytes } from "node:crypto";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { actAs, createMember, DB_URL, inRollback, tryQuery } from "./helpers";

async function createClientRow(db: pg.Client, stage = "won") {
  const { rows: pkg } = await db.query("select id from public.packages where key = 'core'");
  const slug = `test-${randomBytes(4).toString("hex")}`;
  const { rows } = await db.query(
    "insert into public.clients (slug, business_name, stage, package_id) values ($1, 'Test Pools', $2, $3) returning id",
    [slug, stage, pkg[0].id],
  );
  return { id: rows[0].id as string, slug };
}

async function createIntake(db: pg.Client, clientId: string, expires = "now() + interval '30 days'") {
  const token = randomBytes(32).toString("hex");
  await db.query(`insert into public.intake_responses (client_id, token, expires_at) values ($1, $2, ${expires})`, [clientId, token]);
  return token;
}

async function asAnon(db: pg.Client) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
  await db.query("set local role anon");
}

describe.skipIf(!DB_URL)("public intake API", () => {
  it("anonymous callers cannot read intake rows or clients directly", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      await createIntake(db, client.id);
      await asAnon(db);
      const intake = await tryQuery(db, "select * from public.intake_responses");
      expect(intake.error ? 0 : intake.rowCount).toBe(0);
      const clients = await tryQuery(db, "select * from public.clients");
      expect(clients.error ? 0 : clients.rowCount).toBe(0);
    });
  });

  it("returns the form for a valid token and nothing for a wrong or expired one", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const token = await createIntake(db, client.id);
      const expired = await createIntake(db, client.id, "now() - interval '1 minute'");
      await asAnon(db);

      const ok = await db.query("select public.intake_get($1) as r", [token]);
      expect(ok.rows[0].r.business_name).toBe("Test Pools");
      expect(ok.rows[0].r.submitted).toBe(false);

      const wrong = await db.query("select public.intake_get($1) as r", ["nope".repeat(10)]);
      expect(wrong.rows[0].r).toBeNull();
      const old = await db.query("select public.intake_get($1) as r", [expired]);
      expect(old.rows[0].r).toBeNull();
    });
  });

  it("saves progress, and on submit locks the form, fills the client, moves Won to Building and alerts", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db, "won");
      const token = await createIntake(db, client.id);
      await asAnon(db);

      const data = { what_we_do: "Pools", fiscal_name: "Test Pools S.L.", nif: "B12345678", phone: "+34600000000" };
      const saved = await db.query("select public.intake_save($1, $2, 40, false) as ok", [token, data]);
      expect(saved.rows[0].ok).toBe(true);
      const submitted = await db.query("select public.intake_save($1, $2, 80, true) as ok", [token, data]);
      expect(submitted.rows[0].ok).toBe(true);
      const again = await db.query("select public.intake_save($1, $2, 90, false) as ok", [token, data]);
      expect(again.rows[0].ok).toBe(false);

      await db.query("reset role");
      const { rows } = await db.query("select stage, fiscal_name, nif, phone from public.clients where id = $1", [client.id]);
      expect(rows[0]).toEqual({ stage: "building", fiscal_name: "Test Pools S.L.", nif: "B12345678", phone: "+34600000000" });
      const alerts = await db.query("select count(*)::int as n from public.alerts where client_id = $1 and rule = 'intake_submitted'", [client.id]);
      expect(alerts.rows[0].n).toBe(1);
      const activity = await db.query("select kind from public.activity where client_id = $1 order by at", [client.id]);
      expect(activity.rows.map((r) => r.kind)).toEqual(expect.arrayContaining(["intake_submitted", "stage_change"]));
    });
  });

  it("rejects non-object or oversized data", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const token = await createIntake(db, client.id);
      await asAnon(db);
      const arr = await tryQuery(db, "select public.intake_save($1, '[1,2]'::jsonb, 0)", [token]);
      expect(arr.error?.code).toBe("22023");
      const big = await tryQuery(db, "select public.intake_save($1, $2, 0)", [token, { blob: "x".repeat(70000) }]);
      expect(big.error?.code).toBe("22023");
    });
  });

  it("lets anonymous clients upload only into their own open token folder, and never read files", async () => {
    await inRollback(async (db) => {
      const client = await createClientRow(db);
      const token = await createIntake(db, client.id);
      const expired = await createIntake(db, client.id, "now() - interval '1 minute'");
      await asAnon(db);

      const own = await tryQuery(db, "insert into storage.objects (bucket_id, name) values ('client-files', $1)", [`intake/${token}/a.webp`]);
      expect(own.error).toBeNull();
      const other = await tryQuery(db, "insert into storage.objects (bucket_id, name) values ('client-files', $1)", [`${client.id}/contract/x.pdf`]);
      expect(other.error).not.toBeNull();
      const old = await tryQuery(db, "insert into storage.objects (bucket_id, name) values ('client-files', $1)", [`intake/${expired}/a.webp`]);
      expect(old.error).not.toBeNull();
      const html = await tryQuery(db, "insert into storage.objects (bucket_id, name) values ('client-files', $1)", [`intake/${token}/x.html`]);
      expect(html.error).not.toBeNull();

      const read = await tryQuery(db, "select * from storage.objects where bucket_id = 'client-files'");
      expect(read.error ? 0 : read.rowCount).toBe(0);

      const registered = await db.query("select public.intake_register_upload($1, 'logo', $2, $3) as id", [
        token,
        `intake/${token}/a.webp`,
        { original_name: "logo.png", colors: ["#1A2B3C", "javascript:alert(1)"] },
      ]);
      expect(registered.rows[0].id).toBeTruthy();
      const escape = await tryQuery(db, "select public.intake_register_upload($1, 'logo', $2)", [token, `intake/${expired}/a.webp`]);
      expect(escape.error?.code).toBe("42501");

      await db.query("reset role");
      const { rows } = await db.query("select kind, meta from public.assets where id = $1", [registered.rows[0].id]);
      expect(rows[0].kind).toBe("logo");
      expect(rows[0].meta.colors).toEqual(["#1a2b3c"]);
    });
  });
});

describe.skipIf(!DB_URL)("pipeline rules", () => {
  it("a client cannot be Won without a package", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      const res = await tryQuery(db, "insert into public.clients (slug, business_name, stage) values ('no-pkg', 'No Package', 'won')");
      expect(res.error?.message).toMatch(/won_needs_package/);
    });
  });

  it("logging a touch writes the timeline with the author", async () => {
    await inRollback(async (db) => {
      const partner = await createMember(db, "partner");
      await actAs(db, partner);
      const { rows } = await db.query("insert into public.clients (slug, business_name) values ('touch-test', 'Touch Test') returning id");
      await db.query("insert into public.touches (client_id, channel, note, by) values ($1, 'whatsapp', 'Sent demo link', $2)", [rows[0].id, partner]);
      const activity = await db.query("select kind, actor, payload from public.activity where client_id = $1 and kind = 'touch'", [rows[0].id]);
      expect(activity.rows).toHaveLength(1);
      expect(activity.rows[0].actor).toBe(partner);
      expect(activity.rows[0].payload.channel).toBe("whatsapp");
    });
  });
});
