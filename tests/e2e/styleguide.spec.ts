import AxeBuilder from "@axe-core/playwright";
import { hydrated } from "./auth-helpers";
import { expect, test } from "@playwright/test";

test.describe("styleguide", () => {
  test("has no WCAG A/AA violations (axe)", async ({ page }) => {
    await page.goto("/styleguide");
    await expect(page.getByRole("heading", { level: 1, name: "The Engine" })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
  });

  test("every focusable element shows a visible focus ring", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard check runs on desktop");
    await page.goto("/styleguide");
    const missing: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        // Next's dev-tools overlay (dev server only, not part of the app or the Worker build).
        if (el.tagName.toLowerCase() === "nextjs-portal") return null;
        const s = getComputedStyle(el);
        const visible = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
        return { visible, name: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}"` };
      });
      if (info && !info.visible) missing.push(info.name);
    }
    expect(missing).toEqual([]);
  });

  test("tabs move with arrow keys", async ({ page }) => {
    await page.goto("/styleguide");
    const tablist = page.getByRole("tablist", { name: "Example in-page tabs" });
    await tablist.getByRole("tab", { name: "Overview" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tablist.getByRole("tab", { name: "Intake" })).toBeFocused();
    await expect(tablist.getByRole("tab", { name: "Intake" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End"); // disabled "Messages" is skipped
    await expect(tablist.getByRole("tab", { name: "Money" })).toBeFocused();
  });

  test("link tabs carry the URL", async ({ page }) => {
    await page.goto("/styleguide/build");
    await expect(page.getByRole("navigation", { name: "Example link tabs" }).getByRole("link", { name: "Build" })).toHaveAttribute("aria-current", "page");
  });

  test("drawer traps focus, closes on Escape and returns focus", async ({ page }) => {
    await page.goto("/styleguide");
    const opener = page.getByRole("button", { name: "Open drawer" });
    await opener.click();
    const drawer = page.getByRole("dialog", { name: "Quick add lead" });
    await expect(drawer).toBeVisible();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("command palette opens with Ctrl+K and filters", async ({ page }) => {
    await page.goto("/styleguide");
    await hydrated(page);
    await page.keyboard.press("Control+k");
    const input = page.getByRole("combobox", { name: /Search clients/ });
    await expect(input).toBeFocused();
    await input.fill("pipe");
    await expect(page.getByRole("option", { name: /Pipeline/ })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(input).toBeHidden();
  });

  test("toasts are announced", async ({ page }) => {
    await page.goto("/styleguide");
    await page.getByRole("button", { name: "Success toast" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Payment recorded" })).toBeVisible();
  });
});

test.describe("engine focus mode", () => {
  // The logic under test (URL, Esc, Back, focus return) lives in the DOM. These runs have no WebGL, which also
  // proves focus mode works on the still fallback (A12), and software-rendered GL cannot starve a busy runner.
  test.use({ reducedMotion: "reduce" });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith("webgl") ? null : (get as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof get;
    });
  });
  test("Focus docks the panel as a sheet; Esc and Back leave and return focus", async ({ page }) => {
    await page.goto("/styleguide");
    await hydrated(page);
    const revenue = page.locator("#engine-root [data-panel=revenue]");
    const focusRevenue = revenue.getByRole("button", { name: "Focus Revenue" });
    await focusRevenue.click();
    const sheet = page.getByRole("dialog", { name: "Focused: Revenue" });
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/\?focus=revenue$/);
    await expect(sheet.getByRole("button", { name: "Close Revenue focus" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page).not.toHaveURL(/focus=/);
    await expect(focusRevenue).toBeFocused();

    await page.locator("#engine-root [data-panel=builds]").getByRole("button", { name: "Focus Builds" }).click();
    await expect(page.getByRole("dialog", { name: "Focused: Builds" })).toBeVisible();
    // Back as the browser button does it; page.goBack() would also wait for a load event that a same-document
    // traversal never fires on a busy dev server.
    await page.evaluate(() => history.back());
    await expect(page).not.toHaveURL(/focus=/);
    await expect(page.getByRole("dialog", { name: "Focused: Builds" })).toBeHidden({ timeout: 10_000 });
  });

  test("?focus= opens that panel's sheet on load", async ({ page }) => {
    await page.goto("/styleguide?focus=health");
    await expect(page.getByRole("dialog", { name: "Focused: Client health" })).toBeVisible();
  });
});
