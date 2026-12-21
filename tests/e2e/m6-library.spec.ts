import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * Sites library: templates are added and retired; the Build tab suggests the best template from the
 * client's business type and intake and records the choice; builds are found by phase and search,
 * and archiving one takes it out of monitoring.
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;
const run = Date.now().toString(36);
const name = `E2E Library ${run}`;
const slug = name.toLowerCase().replace(/\s+/g, "-");
const coastal = `E2E Coastal ${run}`;
const ember = `E2E Ember ${run}`;

test.describe.serial("Sites library and templates", () => {
  test.skip(!canSignIn || !ownerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL (CI seeds them)");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "one run is enough"));
  test.setTimeout(120_000);

  test.beforeAll(async ({}, info) => {
    if (!canSignIn || info.project.name !== "desktop") return;
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { data: client, error } = await admin.from("clients").insert({ slug, business_name: name, vertical: "villa_rental", town: "Marbella" }).select("id").single();
    if (error) throw error;
    const intake = await admin.from("intake_responses").insert({
      client_id: client.id,
      token: `e2e-library-${run}-${"x".repeat(32)}`,
      expires_at: new Date(Date.now() + 864e5).toISOString(),
      data: { visual_identity: "Luxury, bright and Mediterranean", pages_needed: "A gallery and a booking page" },
    });
    if (intake.error) throw intake.error;
    const templates = await admin.from("templates").insert([
      { name: coastal, url: "https://framer.com/t/coastal", verticals: ["villa_rental"], styles: ["premium", "fresh"], pages: ["Gallery", "Booking"] },
      { name: ember, url: "https://framer.com/t/ember", verticals: ["restaurant"], styles: ["bold", "dark"], pages: ["Menu"] },
    ]);
    if (templates.error) throw templates.error;
  });

  test("templates are added from the Templates tab and can be retired", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto("/sites/templates");
    await hydrated(page);
    const minimal = `E2E Minimal ${run}`;
    await page.getByRole("button", { name: "Add template" }).click();
    const drawer = page.getByRole("dialog", { name: "Add template" });
    await drawer.getByLabel("Name").fill(minimal);
    await drawer.getByLabel("Link").fill("https://framer.com/t/minimal");
    await drawer.getByText("Private clinic", { exact: true }).click();
    await drawer.getByText("Minimal", { exact: true }).click();
    await drawer.getByLabel("Pages").fill("Home, Treatments, Contact");
    await drawer.getByRole("button", { name: "Add template" }).click();

    const card = page.getByTestId("template-card").filter({ hasText: minimal });
    await expect(card).toContainText("Private clinic");
    await expect(card).toContainText("Pages: Home, Treatments, Contact");
    await expect(card.getByRole("link", { name: "Open in Framer" })).toHaveAttribute("href", "https://framer.com/t/minimal");

    await card.getByRole("button", { name: "Retire" }).click();
    await expect(page.getByTestId("template-card").filter({ hasText: minimal })).toHaveCount(0);
    await page.getByLabel("Showing").selectOption("retired");
    await expect(page.getByTestId("template-card").filter({ hasText: minimal })).toHaveCount(1);
  });

  test("the Build tab suggests the best template from the intake and records the choice", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/build`);
    await hydrated(page);
    const picker = page.getByTestId("template-picker");
    const first = picker.getByTestId("template-option").first();
    await expect(first).toContainText(coastal);
    await expect(first).toContainText("Made for villa and holiday rentals");
    await expect(first).toContainText("Premium look");
    await expect(picker).toContainText("Add the production site to record a choice.");

    await page.getByRole("button", { name: "Add production site" }).click();
    const drawer = page.getByRole("dialog", { name: "Add site" });
    await drawer.getByLabel("Label").fill("Main site");
    await drawer.getByRole("button", { name: "Add site" }).click();
    await expect(page.getByTestId("checklist")).toBeVisible();

    await picker.getByTestId("template-option").filter({ hasText: coastal }).getByRole("button", { name: "Use this template" }).click();
    await expect(picker.getByTestId("chosen-template")).toContainText(coastal);
  });

  test("the library finds builds by phase and search; archiving stops monitoring", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto("/sites");
    await hydrated(page);
    await page.getByRole("searchbox", { name: "Search" }).fill(name);
    const card = page.getByTestId("build-card").filter({ hasText: `${name} · Main site` });
    await expect(card).toContainText("In progress");
    await expect(card).toContainText(coastal);
    await expect(card.getByRole("link", { name: "Build" })).toHaveAttribute("href", new RegExp(`/clients/${slug}/build\\?site=`));

    // A design concept for the same client, added from the library.
    await page.getByRole("button", { name: "Add build" }).click();
    const add = page.getByRole("dialog", { name: "Add build" });
    await add.getByLabel("Client").selectOption({ label: name });
    await add.getByLabel("Label").fill("Concept A");
    await add.getByLabel("Design file").fill("https://framer.com/projects/concept-a");
    await add.getByRole("button", { name: "Add build" }).click();
    const concept = page.getByTestId("build-card").filter({ hasText: `${name} · Concept A` });
    await expect(concept).toContainText("Design");
    await expect(concept.getByRole("link", { name: "Design" })).toHaveAttribute("href", "https://framer.com/projects/concept-a");

    await page.getByRole("button", { name: /^Design/ }).click();
    await expect(page.getByTestId("build-card").filter({ hasText: name })).toHaveCount(1);

    // Archive the main site: it leaves the active view and the monitoring table.
    await page.getByRole("button", { name: /^All active/ }).click();
    await card.getByRole("button", { name: `Edit ${name} · Main site` }).click();
    const edit = page.getByRole("dialog", { name: "Edit build" });
    await edit.getByLabel("Phase").selectOption("archived");
    await edit.getByRole("button", { name: "Save build" }).click();
    await expect(edit).toBeHidden();
    await expect(page.getByTestId("build-card").filter({ hasText: `${name} · Main site` })).toHaveCount(0);
    await page.getByRole("button", { name: /^Archived/ }).click();
    await expect(page.getByTestId("build-card").filter({ hasText: `${name} · Main site` })).toHaveCount(1);

    await page.goto("/sites/monitoring");
    await expect(page.getByTestId("sites-table")).not.toContainText(name);
  });
});
