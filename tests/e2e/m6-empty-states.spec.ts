import { expect, test } from "@playwright/test";
import { canSignIn, signInAs } from "./auth-helpers";

// Runs before every other browser test (playwright.config.ts), so in CI it sees a database with no
// clients, payments or sites: each page must say what is missing instead of breaking or inventing numbers.
const PAGES = [
  ["/", "Command Center"],
  ["/pipeline", "Pipeline"],
  ["/pipeline/table", "Pipeline"],
  ["/clients", "Clients"],
  ["/sites", "Sites"],
  ["/sites/templates", "Sites"],
  ["/sites/monitoring", "Sites"],
  ["/revenue", "Revenue"],
  ["/goals", "Goals"],
  ["/approvals", "Approvals"],
  ["/settings", "Settings"],
  ["/settings/team", "Team"],
  ["/settings/packages", "Packages and prices"],
  ["/settings/plan", "Plan and targets"],
  ["/settings/notifications", "Notifications"],
  ["/settings/integrations", "Integrations"],
  ["/settings/health", "Health"],
] as const;

test.describe("every page with no data", () => {
  test.skip(!canSignIn || !process.env.E2E_OWNER_EMAIL, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL");

  test("renders, names what is missing, and shows no broken values", async ({ page }) => {
    test.setTimeout(180_000);
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
    // Failed requests are checked by address below; the console's copy of them carries no URL.
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource|favicon|Download the React DevTools|WebGL|THREE/i.test(m.text())) problems.push(`${page.url()}: ${m.text()}`);
    });
    // The theme images in public/theme/ are optional (docs/ENGINE-ASSETS.md): without them the design falls back.
    page.on("response", (r) => {
      if (r.status() >= 400 && !new URL(r.url()).pathname.startsWith("/theme/")) problems.push(`${page.url()}: ${r.status()} ${r.url()}`);
    });

    await signInAs(page, process.env.E2E_OWNER_EMAIL!);
    for (const [path, title] of PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title }).first(), path).toBeVisible();
      await expect(page.getByText("This page could not load."), path).toHaveCount(0);
      const text = await page.locator("main").innerText();
      expect(text, `${path} shows a broken value`).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]|€\s?NaN|Invalid Date/);
    }
    expect(problems).toEqual([]);
  });
});
