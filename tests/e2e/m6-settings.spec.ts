import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

const ownerEmail = process.env.E2E_OWNER_EMAIL;
const partnerEmail = process.env.E2E_PARTNER_EMAIL;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

test.describe("M6 settings", () => {
  test.skip(!canSignIn || !ownerEmail || !partnerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_*_EMAIL");

  test("health shows jobs, usage and errors, and a browser error lands in the log", async ({ page }) => {
    await signInAs(page, partnerEmail!);
    const marker = `e2e browser error ${Array.from({ length: 12 }, () => "ghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 17)]).join("")}`;
    await page.evaluate((m) => setTimeout(() => { throw new Error(m); }), marker);
    await page.goto("/settings/health");
    await expect(page.getByRole("heading", { name: "Health" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Scheduled jobs" })).toBeVisible();
    await expect(page.getByText("Hub requests today")).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(page.getByTestId("app-errors")).toContainText(marker, { timeout: 2000 });
    }).toPass({ timeout: 30_000 });

    const row = page.getByTestId("app-errors").locator("li", { hasText: marker });
    await row.getByRole("button", { name: "Mark fixed" }).click();
    await expect(page.getByText("Marked fixed")).toBeVisible();
    await expect(page.getByTestId("app-errors").getByText(marker)).toHaveCount(0);
  });

  test("the partner sees the team but cannot manage it or the prices", async ({ page }) => {
    await signInAs(page, partnerEmail!);
    await page.goto("/settings/team");
    await expect(page.getByRole("table", { name: "Team members" })).toContainText("Test Owner");
    await expect(page.getByRole("button", { name: "Invite" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await page.goto("/settings/packages");
    await expect(page.getByTestId("owner-only")).toBeVisible();
  });

  test("the owner edits prices with validation", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto("/settings/packages");
    await hydrated(page);
    const core = page.getByRole("form", { name: "Core package" });
    await expect(core.getByLabel("Build, €")).toHaveValue("1490");
    await core.getByLabel("Monthly, €").fill("lots");
    await core.getByRole("button", { name: "Save" }).click();
    await expect(core.getByRole("alert")).toHaveText(/Prices are euros/);
  });

  test("the owner invites, removes and restores someone, who is told when access is gone", async ({ page, browser }) => {
    test.skip(!local, "creates and removes accounts: local Supabase only");
    const stamp = Date.now();
    const email = `m6-${stamp}@test.invalid`;
    // Each run (desktop, phone, retries) leaves a restored member behind, so the name is unique too.
    const name = `Temp Helper ${stamp}`;
    await signInAs(page, ownerEmail!);
    await page.goto("/settings/team");
    await hydrated(page);
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Invite" }).click();
    await expect(page.getByText("Invited: they can now sign in with a link")).toBeVisible();
    await expect(page.getByRole("list", { name: "Invites not used yet" })).toContainText(email);

    // They sign in once, so they have a profile.
    const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: name } });
    await page.reload();
    await expect(page.getByRole("table", { name: "Team members" })).toContainText(name);

    const row = page.getByRole("row", { name: new RegExp(name) });
    await row.getByRole("button", { name: "Remove" }).click();
    await row.getByRole("button", { name: `Remove ${name}` }).click();
    await expect(page.getByText(`${name} no longer has access`)).toBeVisible();

    const theirs = await browser.newPage();
    const { data } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    await theirs.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=magiclink`);
    await theirs.goto("/");
    await expect(theirs).toHaveURL(/\/login/);
    await expect(theirs.getByText("Your access to the hub was removed")).toBeVisible();

    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Invite" }).click();
    await expect(page.getByText("Access restored")).toBeVisible();
    await theirs.goto("/");
    await expect(theirs).toHaveURL(/\/$/);
    await theirs.close();
  });
});
