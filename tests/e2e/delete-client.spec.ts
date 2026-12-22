import { expect, test } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

const ownerEmail = process.env.E2E_OWNER_EMAIL;
const partnerEmail = process.env.E2E_PARTNER_EMAIL;

test("the owner deletes a prospect; the partner has no button for it", async ({ page, browser }, info) => {
  test.skip(!canSignIn || !ownerEmail || !partnerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_*_EMAIL");
  test.skip(info.project.name !== "desktop", "one run is enough");
  test.setTimeout(120_000);
  const name = `E2E Remove ${Date.now().toString(36)}`;

  await signInAs(page, ownerEmail!);
  await page.goto("/clients");
  await hydrated(page);
  // Desktop shows two: one in the rail, one on the page.
  await page.getByRole("main").getByRole("button", { name: "Quick add", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Quick add lead" });
  await add.getByLabel("Business name").fill(name);
  await add.getByLabel("Phone or WhatsApp").fill("+34 600 111 333");
  await add.getByLabel("Vertical").selectOption("renovation");
  await add.getByLabel("Town").fill("Marbella");
  await add.getByRole("button", { name: "Add lead", exact: true }).click();
  await expect(add).toBeHidden();
  await page.goto("/clients");
  await page.getByRole("link", { name }).first().click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

  const other = await browser.newPage();
  await signInAs(other, partnerEmail!);
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(other.getByRole("button", { name: "Delete client" })).toHaveCount(0);
  await other.close();

  await hydrated(page);
  await page.getByRole("button", { name: "Delete client" }).click();
  await page.getByRole("dialog", { name: `Delete ${name}?` }).getByRole("button", { name: "Delete for good" }).click();
  await page.waitForURL((u) => u.pathname === "/clients");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  await page.goto("/approvals");
  await expect(page.getByText(name).first()).toBeVisible();
});
