import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/** True when the run can mint sign-in links for test users (service role key available). */
export const canSignIn = Boolean(url && serviceKey);

/** Signs `page` in as `email` through the real /auth/confirm route, without an inbox. */
export async function signInAs(page: Page, email: string) {
  const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await page.waitForURL((u) => u.pathname === "/");
}
