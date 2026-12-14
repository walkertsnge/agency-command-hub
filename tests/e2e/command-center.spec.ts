import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * The Engine on the real Command Center (checkpoints 6 and 8): no axe violations with the scene running, and focus
 * mode opens, leaves with Esc and Back, and hands keyboard focus back. Needs a signed-in owner (CI seeds one).
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;

test.describe("command center", () => {
  test.skip(!canSignIn || !ownerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL (CI seeds them)");

  test("has no WCAG A/AA violations (axe)", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto("/");
    await hydrated(page);
    await expect(page.getByRole("heading", { name: "Revenue", exact: true })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test.describe("focus mode", () => {
    // DOM logic only; without WebGL the page shows its still backdrop, which this also covers.
    test.use({ reducedMotion: "reduce" });
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
          return type.startsWith("webgl") ? null : (get as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
        } as typeof get;
      });
    });

    test("Focus Revenue docks the sheet; Esc and Back leave", async ({ page }) => {
      await signInAs(page, ownerEmail!);
      await page.goto("/");
      await hydrated(page);
      const focusRevenue = page.locator("[data-panel=revenue]").getByRole("button", { name: "Focus Revenue" });
      await focusRevenue.click();
      const sheet = page.getByRole("dialog", { name: "Focused: Revenue" });
      await expect(sheet).toBeVisible();
      await expect(page).toHaveURL(/\?focus=revenue$/);
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(focusRevenue).toBeFocused();

      await page.locator("[data-panel=pipeline]").getByRole("button", { name: "Focus Pipeline" }).click();
      await expect(page.getByRole("dialog", { name: "Focused: Pipeline" })).toBeVisible();
      await page.evaluate(() => history.back());
      await expect(page.getByRole("dialog", { name: "Focused: Pipeline" })).toBeHidden({ timeout: 10_000 });
    });
  });
});
