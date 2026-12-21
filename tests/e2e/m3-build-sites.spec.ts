import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * M3 acceptance: creating a production site creates its checklist; ticking the sign-off without an
 * evidence file is blocked (and the domain step stays locked until it is ticked with evidence);
 * the brief is generated from the intake; /sites lists the site with "No data yet" until the
 * monitor has run.
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;
const name = `E2E Build ${Date.now().toString(36)}`;
const slug = name.toLowerCase().replace(/\s+/g, "-");

test.describe.serial("M3: build checklist and sites", () => {
  test.skip(!canSignIn || !ownerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL (CI seeds them)");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "one run is enough"));
  test.setTimeout(120_000);

  test.beforeAll(async ({}, info) => {
    if (!canSignIn || info.project.name !== "desktop") return;
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { error } = await admin.from("clients").insert({ slug, business_name: name, vertical: "renovation", town: "Marbella", whatsapp: "+34600111222" });
    if (error) throw error;
  });

  test("adding a production site creates the checklist; sign-off needs evidence; domain step locked", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/build`);
    await hydrated(page);
    await expect(page.getByTestId("client-build")).toHaveText("No site yet");

    await page.getByRole("button", { name: "Add production site" }).click();
    const drawer = page.getByRole("dialog", { name: "Add site" });
    await drawer.getByLabel("Cloudflare Pages project").fill("e2e-build-site");
    await drawer.getByLabel("Repo URL").fill("https://github.com/example/e2e-build-site");
    await drawer.getByLabel("Custom domain").fill("e2e-build.example");
    await drawer.getByRole("button", { name: "Add site" }).click();

    const checklist = page.getByTestId("checklist");
    await expect(checklist).toBeVisible();
    await expect(checklist.locator('input[type="checkbox"]')).toHaveCount(39);
    await expect(page.getByTestId("build-progress")).toHaveText("0%");
    await expect(page.getByTestId("client-build")).toHaveText("0%");
    await expect(page.getByRole("link", { name: "Open repo" })).toHaveAttribute("href", "https://github.com/example/e2e-build-site");

    // The domain step is locked until the written sign-off is ticked.
    const domainBox = page.getByTestId("check-domain.owner").getByRole("checkbox");
    await expect(domainBox).toBeDisabled();

    // Ticking the sign-off without evidence opens the evidence drawer instead of ticking.
    const signoff = page.getByTestId("check-signoff.written").getByRole("checkbox");
    await signoff.click();
    const evidence = page.getByRole("dialog", { name: "Attach evidence" });
    await expect(evidence).toBeVisible();
    await evidence.getByRole("button", { name: "Attach and tick" }).click();
    await expect(evidence.getByRole("alert")).toContainText("Choose a file");
    await page.keyboard.press("Escape");
    await expect(evidence).toBeHidden();
    await expect(signoff).not.toBeChecked();
    await page.reload();
    await hydrated(page);
    await expect(page.getByTestId("check-signoff.written").getByRole("checkbox")).not.toBeChecked();

    // With a written approval attached, it ticks and the domain step unlocks.
    await page.getByTestId("check-signoff.written").getByRole("checkbox").click();
    await page
      .getByRole("dialog", { name: "Attach evidence" })
      .getByTestId("evidence-file")
      .setInputFiles({ name: "approval.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 approved by the client\n") });
    await page.getByRole("button", { name: "Attach and tick" }).click();
    await expect(page.getByTestId("check-signoff.written").getByRole("checkbox")).toBeChecked();
    await expect(page.getByTestId("check-signoff.written")).toContainText("Evidence: approval.pdf");
    await expect(page.getByTestId("check-signoff.written")).toContainText("Done by");
    await expect(page.getByTestId("check-domain.owner").getByRole("checkbox")).toBeEnabled();
    await expect(page.getByTestId("build-progress")).toHaveText("3%");
  });

  test("the build brief is assembled from the intake and ticks its step", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/build`);
    await hydrated(page);
    await page.getByRole("button", { name: "Generate build brief" }).click();
    const brief = page.getByTestId("brief");
    await expect(brief).toContainText(`**${name}**`);
    await expect(brief).toContainText("## The one action");
    await expect(brief).toContainText("wa.me/34600111222");
    await expect(page.getByTestId("check-build.brief").getByRole("checkbox")).toBeChecked();
  });

  test("the site shows on the Sites tab and /sites with no invented numbers", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/sites`);
    await hydrated(page);
    const card = page.getByTestId("site-card");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("e2e-build-site · main");
    await expect(card).toContainText("No data yet");

    await page.goto("/sites/monitoring");
    const row = page.getByTestId("sites-table").getByRole("row").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("e2e-build-site");
    await expect(row).toContainText("No data yet");
    await expect(page.getByText("Monitor jobs")).toBeVisible();
  });
});
