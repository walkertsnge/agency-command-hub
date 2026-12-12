import { randomUUID } from "node:crypto";
import pg from "pg";

export const DB_URL = process.env.SUPABASE_DB_URL;

/** Runs `fn` inside a transaction that is always rolled back. */
export async function inRollback<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
  try {
    await db.query("begin");
    return await fn(db);
  } finally {
    await db.query("rollback").catch(() => {});
    await db.end();
  }
}

/** Creates an invited auth user (and therefore a profile) inside the current transaction. */
export async function createMember(db: pg.Client, role: "owner" | "partner"): Promise<string> {
  const id = randomUUID();
  const email = `${role}-${id}@test.invalid`;
  await db.query("insert into public.allowed_emails (email, role) values ($1, $2)", [email, role]);
  await db.query(
    `insert into auth.users (id, instance_id, aud, role, email)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2)`,
    [id, email],
  );
  return id;
}

/** Switches the transaction to the `authenticated` role as the given user, as PostgREST would. */
export async function actAs(db: pg.Client, userId: string) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  await db.query("set local role authenticated");
}

/** Runs a statement under a savepoint and returns the Postgres error, or null if it succeeded. */
export async function tryQuery(db: pg.Client, sql: string, params: unknown[] = []) {
  await db.query("savepoint attempt");
  try {
    const result = await db.query(sql, params);
    await db.query("release savepoint attempt");
    return { error: null as null | { code?: string; message: string }, rowCount: result.rowCount };
  } catch (e) {
    await db.query("rollback to savepoint attempt");
    const err = e as { code?: string; message: string };
    return { error: { code: err.code, message: err.message }, rowCount: 0 };
  }
}
