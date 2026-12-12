import { expect, test } from "@playwright/test";
import { canSignIn, signInAs } from "./auth-helpers";

const ownerEmail = process.env.E2E_OWNER_EMAIL;
const partnerEmail = process.env.E2E_PARTNER_EMAIL;

test.describe("roles", () => {
  test.skip(!canSignIn || !ownerEmail || !partnerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_*_EMAIL");

  test("the owner sees integrations", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await expect(page.getByTestId("role")).toHaveText("owner");
    await page.goto("/settings/integrations");
    await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "stripe" })).toBeVisible();
  });

  test("the partner cannot open integrations", async ({ page }) => {
    await signInAs(page, partnerEmail!);
    await expect(page.getByTestId("role")).toHaveText("partner");
    await page.goto("/settings/integrations");
    await expect(page.getByTestId("owner-only")).toBeVisible();
    await expect(page.getByRole("cell", { name: "stripe" })).toHaveCount(0);
  });
});
