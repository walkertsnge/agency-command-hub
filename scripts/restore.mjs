// npm run restore -- backups/<date> --yes
// Puts a backup back into the database at SUPABASE_DB_URL: replaces every table's rows with the backup's
// (the approval log only gains rows), then uploads the saved files. Needs --yes, because it overwrites.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

for (const file of [".env.local", ".dev.vars"]) {
  try {
    process.loadEnvFile(file);
  } catch {}
}
const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!dir || !fs.existsSync(path.join(dir, "data.sql"))) {
  console.error("Usage: npm run restore -- backups/<date> --yes   (the folder that holds data.sql)");
  process.exit(1);
}
const dbUrl = process.env.SUPABASE_DB_URL;
if (!dbUrl) {
  console.error("SUPABASE_DB_URL is not set (.env.local).");
  process.exit(1);
}
const host = new URL(dbUrl).hostname;
if (!process.argv.includes("--yes")) {
  console.error(`This replaces the data in the database at ${host} with ${dir}. Run again with --yes to go ahead.`);
  process.exit(1);
}

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
try {
  await db.query("begin");
  await db.query(fs.readFileSync(path.join(dir, "data.sql"), "utf8"));
  await db.query("commit");
  console.log(`Data restored into ${host}.`);
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(`Restore failed, nothing was changed: ${e.message}`);
  process.exit(1);
} finally {
  await db.end();
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const filesDir = path.join(dir, "files");
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const files = walk(filesDir);
if (files.length && (!url || !key)) console.log(`Files: ${files.length} not uploaded (needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)`);
let uploaded = 0;
for (const file of url && key ? files : []) {
  const [bucket, ...rest] = path.relative(filesDir, file).split(path.sep);
  const res = await fetch(`${url}/storage/v1/object/${bucket}/${rest.map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "x-upsert": "true" },
    body: fs.readFileSync(file),
  });
  if (res.ok) uploaded++;
  else console.warn(`  could not upload ${bucket}/${rest.join("/")}: ${res.status}`);
}
if (files.length && url && key) console.log(`Files: ${uploaded} of ${files.length} uploaded.`);
