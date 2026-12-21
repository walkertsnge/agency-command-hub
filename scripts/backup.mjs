// npm run backup
// Saves every row of the hub's database and every uploaded file to backups/<date>/ on this computer.
// The free Supabase plan keeps no backups you can restore, so run this weekly (docs/BACKUPS.md).
// Needs SUPABASE_DB_URL (.env.local), and NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for files.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { buildBackupSql } from "./backup-sql.mjs";

for (const file of [".env.local", ".dev.vars"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}
const dbUrl = process.env.SUPABASE_DB_URL;
if (!dbUrl) {
  console.error("SUPABASE_DB_URL is not set. Put the session pooler URI in .env.local (docs/SETUP.md §3).");
  process.exit(1);
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const dir = path.resolve("backups", stamp);
fs.mkdirSync(path.join(dir, "files"), { recursive: true });

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
let files = [];
try {
  await db.query("begin isolation level repeatable read read only"); // one consistent moment
  const { sql, counts } = await buildBackupSql(db);
  fs.writeFileSync(path.join(dir, "data.sql"), sql);
  files = (await db.query("select bucket_id, name from storage.objects order by bucket_id, name")).rows;
  await db.query("commit");
  const rows = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`Data: ${rows} rows from ${Object.keys(counts).length} tables -> ${path.join(dir, "data.sql")}`);
} finally {
  await db.end();
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!files.length) console.log("Files: none uploaded yet");
else if (!url || !key) console.log(`Files: ${files.length} not saved (needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)`);
else {
  let saved = 0;
  for (const f of files) {
    const res = await fetch(`${url}/storage/v1/object/${f.bucket_id}/${f.name.split("/").map(encodeURIComponent).join("/")}`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      console.warn(`  could not download ${f.bucket_id}/${f.name}: ${res.status}`);
      continue;
    }
    const target = path.join(dir, "files", f.bucket_id, ...f.name.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    saved++;
  }
  console.log(`Files: ${saved} of ${files.length} -> ${path.join(dir, "files")}`);
}
console.log("Keep this folder somewhere safe and private: it holds client data.");
