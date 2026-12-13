import { createClient } from "@supabase/supabase-js";

/**
 * Creates the owner and partner test accounts on a LOCAL Supabase (CI). Runs only when
 * E2E_SEED=1, and refuses any URL that is not localhost, so it can never touch production.
 */
export default async function globalSetup() {
  if (process.env.E2E_SEED !== "1") return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`E2E_SEED refuses non-local Supabase: ${url}`);
  if (!key) throw new Error("E2E_SEED needs SUPABASE_SERVICE_ROLE_KEY");

  const admin = createClient(url, key, { auth: { persistSession: false } });
  const users = [
    { email: process.env.E2E_OWNER_EMAIL, role: "owner", name: "Test Owner" },
    { email: process.env.E2E_PARTNER_EMAIL, role: "partner", name: "Test Partner" },
  ] as const;

  for (const u of users) {
    if (!u.email) throw new Error("E2E_SEED needs E2E_OWNER_EMAIL and E2E_PARTNER_EMAIL");
    const invite = await admin.from("allowed_emails").upsert({ email: u.email, role: u.role }, { onConflict: "email" });
    if (invite.error) throw invite.error;
    const created = await admin.auth.admin.createUser({ email: u.email, email_confirm: true, user_metadata: { full_name: u.name } });
    if (created.error && !/already/i.test(created.error.message)) throw created.error;
  }
}
