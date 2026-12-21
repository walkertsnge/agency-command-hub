// npm run seed [-- --owner you@example.com]
// Loads supabase/seed.sql into the database at SUPABASE_DB_URL (.env.local), in one transaction.
// Changes nothing that exists already. With --owner, also invites that address as the first owner.
import fs from "node:fs";
import pg from "pg";

for (const file of [".env.local", ".dev.vars"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL is not set. Put the session pooler URI in .env.local (docs/SETUP.md §3).");
  process.exit(1);
}
const ownerAt = process.argv.indexOf("--owner");
const owner = ownerAt > 0 ? process.argv[ownerAt + 1] : null;
if (ownerAt > 0 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(owner ?? "")) {
  console.error("--owner needs an email address.");
  process.exit(1);
}

const tables = ["packages", "ranks", "checklist_templates", "plan", "app_settings", "integrations"];
const count = async (db) => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await db.query(`select count(*)::int as n from public.${t}`)).rows[0].n])));

const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  const before = await count(db);
  await db.query("begin");
  await db.query(fs.readFileSync(new URL("../supabase/seed.sql", import.meta.url), "utf8"));
  if (owner) await db.query("insert into public.allowed_emails (email, role) values (lower($1), 'owner') on conflict (email) do nothing", [owner]);
  await db.query("commit");
  const after = await count(db);
  for (const t of tables) console.log(`${t.padEnd(20)} ${after[t]} rows${after[t] > before[t] ? ` (${after[t] - before[t]} added)` : ""}`);
  if (owner) console.log(`Invited ${owner} as owner. Sign in at /login with that address.`);
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(`Seed failed, nothing was changed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
