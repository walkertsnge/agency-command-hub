import { devices, expect, test, type Page } from "@playwright/test";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * M2 acceptance: quick-add a lead on a 390px viewport, drag it through to Won (with the
 * mandate warning), send an intake link, complete the form on a phone, see the answers in the
 * Intake and Brand tabs, and prove uploaded files are only reachable by signed URL.
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;
const name = `E2E Pools ${Date.now().toString(36)}`;

/** Drags the test card to a column, and again if a drop did not land (dev server under load). */
async function dragTo(page: Page, to: string) {
  const landed = page.getByTestId(`column-${to}`).getByText(name);
  await expect(async () => {
    if (!(await landed.isVisible())) await drag(page, to);
    await expect(landed).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 30_000 });
}

async function drag(page: Page, to: string) {
  const handle = page.getByRole("button", { name: `Drag ${name}` });
  const from = (await handle.boundingBox())!;
  const target = (await page.getByTestId(`column-${to}`).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(target.x + target.width / 2, target.y + 90, { steps: 12 });
  await page.mouse.up();
}

/** A real PNG made by the browser, so client-side compression and palette extraction run for real. */
async function png(page: Page, colour: string) {
  const dataUrl = await page.evaluate((c) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 48 });
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 64, 48);
    return canvas.toDataURL("image/png");
  }, colour);
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

test.describe.serial("M2: pipeline and intake", () => {
  test.skip(!canSignIn || !ownerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL (CI seeds them)");
  // Playwright needs the object pattern for fixtures, even when none are used.
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "one run: the test sets its own viewports"));
  test.setTimeout(120_000);

  let intakeUrl = "";
  let slug = "";

  test("quick add on a phone, drag to Won with the mandate warning, send the intake link", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, ownerEmail!);

    await page.getByRole("button", { name: "Quick add lead" }).click();
    const drawer = page.getByRole("dialog", { name: "Quick add lead" });
    await drawer.getByLabel("Business name").fill(name);
    await drawer.getByLabel("Phone or WhatsApp").fill("+34 600 111 222");
    await drawer.getByLabel("Vertical").selectOption("renovation");
    await drawer.getByLabel("Town").fill("Marbella");
    await drawer.getByText("B · Sniper demo").click();
    await drawer.getByRole("button", { name: "Add lead", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: `${name} added as a lead` })).toBeVisible();

    // Wide enough that every column is on screen for the drags.
    await page.setViewportSize({ width: 3000, height: 1000 });
    await page.goto("/pipeline");
    await hydrated(page);
    await expect(page.getByTestId("column-lead").getByText(name)).toBeVisible();

    for (const stage of ["demo_built", "contacted", "sitdown_booked", "proposal_sent"]) {
      await dragTo(page, stage);
    }

    const move = page.getByRole("dialog", { name: `Move ${name}` });
    await expect(async () => {
      if (!(await move.isVisible())) await drag(page, "won");
      await expect(move).toBeVisible({ timeout: 4000 });
    }).toPass({ timeout: 30_000 });
    await expect(move.getByLabel("Package")).not.toHaveValue("");
    await move.getByLabel("Deposit (50% of the build)").selectOption("requested");
    await move.getByLabel("SEPA mandate").selectOption("missing");
    await expect(move.getByTestId("mandate-warning")).toBeVisible();
    await move.getByRole("button", { name: "Move to Won anyway" }).click();
    await expect(page.getByTestId("column-won").getByText(name)).toBeVisible();

    await page.getByTestId("column-won").getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    slug = new URL(page.url()).pathname.split("/")[2];
    await expect(page.getByTestId("client-stage")).toHaveText("Won");
    await expect(page.getByTestId("timeline")).toContainText("Moved from Proposal sent to Won");

    await page.getByRole("button", { name: "Send intake link" }).click();
    const link = page.getByRole("dialog", { name: "Intake link" });
    await expect(link.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/34600111222\?text=/);
    intakeUrl = await link.getByTestId("intake-url").inputValue();
    expect(intakeUrl).toMatch(/\/intake\/[a-f0-9]{64}$/);

    // The same link, straight from the Clients page: once from the row, once by typing the name.
    await page.goto("/clients");
    await hydrated(page);
    await page.getByRole("button", { name: `Send intake link to ${name}` }).click();
    await expect(page.getByRole("dialog", { name: "Intake link" }).getByTestId("intake-url")).toHaveValue(intakeUrl);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Get intake link" }).click();
    const quick = page.getByRole("dialog", { name: "Get intake link" });
    await quick.getByLabel("Business name").fill(name);
    await expect(quick.getByRole("button", { name: "Add as a lead and copy link" })).toHaveCount(0); // no duplicates
    await quick.getByRole("button", { name: `Copy intake link for ${name}` }).click();
    await expect(page.getByRole("dialog", { name: "Intake link" }).getByTestId("intake-url")).toHaveValue(intakeUrl);
  });

  test("the client completes the intake form on a phone, without signing in", async ({ browser }, info) => {
    const context = await browser.newContext({ ...devices["Pixel 7"], baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    await page.goto(intakeUrl);
    await hydrated(page);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

    await page.getByLabel("What exactly do you do, in your own words?").fill("Pool building and renovation on the Costa del Sol.");
    await page.getByLabel("What don't you offer, or don't want to be known for?").fill("Above-ground pools.");
    await page.getByLabel("Who are your customers?").fill("Villa owners and holiday-let managers.");
    await page.getByLabel("What is the main purpose of the website?").selectOption("enquiries");
    await page.getByLabel("Your main competitors").fill("Sol Pools, Marbella Pools");
    await page.getByLabel("Fiscal name").fill("E2E Pools S.L.");
    await page.getByLabel("NIF / CIF").fill("B12345678");
    await page.getByLabel("Does your email run on that domain?").selectOption("yes");

    const photos = await Promise.all(Array.from({ length: 10 }, (_, i) => png(page, `hsl(${i * 36} 60% 45%)`)));
    await page.getByTestId("intake-photos").setInputFiles(photos.map((buffer, i) => ({ name: `photo-${i + 1}.png`, mimeType: "image/png", buffer })));
    await expect(page.getByTestId("intake-upload")).toHaveCount(10, { timeout: 30_000 });
    await page.getByTestId("intake-logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await png(page, "#c0392b") });
    await expect(page.getByTestId("intake-upload")).toHaveCount(11, { timeout: 15_000 });
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

    await page.getByRole("button", { name: "Send my answers" }).click();
    await expect(page.getByText("Thank you. We have your answers.")).toBeVisible();
    await context.close();
  });

  test("the answers show in the Intake and Brand tabs, and files are only reachable by signed URL", async ({ page, request }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/intake`);
    await expect(page.getByText(/^Submitted /)).toBeVisible();
    await expect(page.getByLabel("What exactly do you do, in your own words?")).toHaveValue("Pool building and renovation on the Costa del Sol.");
    await expect(page.getByLabel("NIF / CIF")).toHaveValue("B12345678");
    // Submitting the intake moves a Won client to Building.
    await expect(page.getByTestId("client-stage")).toHaveText("Building");

    // Once answered, the Clients page leads to the answers instead of offering a new, blank form.
    await page.goto("/clients");
    await expect(page.getByRole("link", { name: `Intake answers from ${name}` })).toBeVisible();
    await expect(page.getByRole("button", { name: `Copy intake link for ${name}` })).toHaveCount(0);

    await page.goto(`/clients/${slug}/brand`);
    await expect(page.getByTestId("photo-asset")).toHaveCount(10);
    await expect(page.getByTestId("logo-asset")).toHaveCount(1);
    await expect(page.getByTestId("palette").locator("li label")).not.toHaveCount(0);

    const src = (await page.getByTestId("photo-asset").first().locator("img").getAttribute("src"))!;
    expect(src).toContain("/storage/v1/object/sign/client-files/");
    expect((await request.get(src)).status()).toBe(200);
    const publicUrl = src.replace("/object/sign/", "/object/public/").split("?")[0];
    expect((await request.get(publicUrl)).status()).not.toBe(200);
    const anonUrl = src.replace("/object/sign/", "/object/").split("?")[0];
    const anon = await request.get(anonUrl, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } });
    expect(anon.status()).not.toBe(200);
  });
});
