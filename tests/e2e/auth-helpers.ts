import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/** True when the run can mint sign-in links for test users (service role key available). */
export const canSignIn = Boolean(url && serviceKey);

/** Waits until React has hydrated the page (see components/hydration-mark.tsx). */
export async function hydrated(page: Page) {
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
}

/**
 * Signs `page` in as `email` through the real /auth/confirm route, without an inbox.
 * A new link replaces the user's previous one, so tests running in parallel as the same user
 * can spend each other's links: try again with a fresh link when that happens.
 */
export async function signInAs(page: Page, email: string, { rankUp = false } = {}) {
  // Another test may move the rank at any moment: keep its full-screen moment out of this one.
  if (!rankUp)
    await page.addInitScript(() => {
      const show = HTMLDialogElement.prototype.showModal;
      HTMLDialogElement.prototype.showModal = function () {
        if (this.getAttribute("aria-labelledby") !== "rank-up-title") show.call(this);
      };
    });
  const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    await page.goto(`/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink`);
    await page.waitForURL((u) => u.pathname === "/" || u.pathname === "/login");
    if (new URL(page.url()).pathname === "/") return hydrated(page);
    if (attempt === 4) throw new Error(`Could not sign in as ${email}`);
  }
}

/** Makes WebGL unavailable on the page, so the engine shows its still fallback (A12) and costs no GPU time. */
export async function withoutWebGL(page: Page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith("webgl") ? null : (get as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof get;
  });
}
