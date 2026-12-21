// Shared by backup.mjs and the database test: what a backup contains and how it is written.

/** Every table in the public schema. */
export const TABLES_QUERY = `
  select c.relname as name
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  order by c.relname`;

/** Tables that only ever gain rows: a restore adds the backup's rows and never clears them first. */
const APPEND_ONLY = new Set(["approval_log"]);

/**
 * One self-contained SQL file. Rows travel as JSON and are put back with jsonb_populate_recordset, so
 * every column type survives. Triggers and foreign keys are off while restoring (replica mode), so
 * nothing fires twice (alerts, the timeline) and the order of tables does not matter.
 */
export async function buildBackupSql(db, now = new Date()) {
  const tables = (await db.query(TABLES_QUERY)).rows.map((r) => r.name);
  const parts = [
    `-- Command Hub data backup, ${now.toISOString()}`,
    "-- Restore into a database that has the migrations applied: npm run restore -- <this folder> --yes (docs/BACKUPS.md)",
    "set session_replication_role = replica;",
  ];
  /** @type {Record<string, number>} */
  const counts = {};

  // Sign-in accounts: only what a profile needs to exist. People sign in again with a new link.
  const users = (await db.query("select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email)), '[]') as rows from auth.users")).rows[0].rows;
  counts["auth.users"] = users.length;
  parts.push(
    `insert into auth.users (id, instance_id, aud, role, email)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email
from jsonb_to_recordset($json$${JSON.stringify(users)}$json$::jsonb) as u(id uuid, email text)
on conflict (id) do nothing;`,
  );

  for (const name of tables) {
    const { rows } = await db.query(`select coalesce(jsonb_agg(to_jsonb(t)), '[]') as rows from public."${name}" t`);
    const data = rows[0].rows;
    counts[name] = data.length;
    const json = JSON.stringify(data);
    if (json.includes("$json$")) throw new Error(`Table ${name} contains the text $json$; cannot write it safely`);
    // Plain DELETE, not TRUNCATE ... CASCADE, which would reach the append-only approval log through its keys.
    if (!APPEND_ONLY.has(name)) parts.push(`delete from public."${name}";`);
    if (data.length) {
      parts.push(`insert into public."${name}" select * from jsonb_populate_recordset(null::public."${name}", $json$${json}$json$::jsonb) on conflict do nothing;`);
    }
  }
  parts.push("set session_replication_role = origin;", "");
  return { sql: parts.join("\n\n"), counts };
}
