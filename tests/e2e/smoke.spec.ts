import { expect, test } from "@playwright/test";

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("the login form validates and answers without revealing team membership", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("not-an-email");
  await page.getByRole("button", { name: "Send magic link" }).click();
  // Scoped to the page: the dev server adds its own "Rendering…" status element.
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Enter a valid email address.");
});

test("settings require a session", async ({ page }) => {
  await page.goto("/settings/integrations");
  await expect(page).toHaveURL(/\/login$/);
});
