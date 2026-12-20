import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { madridDate, parsePhases, planLength } from "@/lib/plan";
import { rankName, rankState } from "@/lib/ranks";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * M5 acceptance on the real pages: the rank follows MRR and its moment plays once; the day number and the gates are
 * right for a start date set in Settings; numbers are logged with +1; an edit request, a monthly report and the
 * approval log work end to end. Each alert rule has its own test in tests/db/alerts.test.ts.
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;
const partnerEmail = process.env.E2E_PARTNER_EMAIL;
const run = Date.now().toString(36);
const name = `E2E Retainer ${run}`;
const slug = name.toLowerCase().replace(/\s+/g, "-");
const DAY = 86_400_000;

let admin: SupabaseClient;
let clientId = "";
let reportPath = "";

const noViolations = async (page: Page) => {
  await expect(page).toHaveTitle(/./); // a refresh after an action replaces the title for a moment
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

test.describe.serial("M5: ranks, goals, retainer, approvals", () => {
  test.skip(!canSignIn || !ownerEmail || !partnerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and the E2E emails (CI seeds them)");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "one run is enough"));
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(120_000);

  test.beforeAll(async ({}, info) => {
    if (!canSignIn || info.project.name !== "desktop") return;
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { data: core } = await admin.from("packages").select("id").eq("key", "core").single();
    const { data, error } = await admin
      .from("clients")
      .insert({ slug, business_name: name, vertical: "renovation", town: "Marbella", stage: "live", package_id: core!.id, deposit_status: "paid", whatsapp: "+34600111333" })
      .select("id")
      .single();
    if (error) throw error;
    clientId = data.id;
  });

  test("a new retainer raises the rank, and its moment plays once", async ({ page }) => {
    const { error } = await admin.from("subscriptions").insert({ client_id: clientId, stripe_subscription_id: `sub_m5${run}`, monthly_cents: 60_000, status: "active", started_at: new Date().toISOString() });
    if (error) throw error;
    await signInAs(page, ownerEmail!, { rankUp: true });
    const moment = page.getByRole("dialog", { name: /^You reached/ });
    // The first visit to a page also waits for the dev server to build it.
    await expect(page.getByTestId("rank")).not.toContainText("no data yet", { timeout: 20_000 });
    await expect(moment).toBeVisible({ timeout: 15_000 });
    await moment.getByRole("button", { name: "Continue" }).click();
    await expect(moment).toBeHidden();

    const [{ data: ranks }, { data: subs }] = await Promise.all([
      admin.from("ranks").select("position, tier, name, level, mrr_cents"),
      admin.from("subscriptions").select("monthly_cents").in("status", ["active", "trialing", "past_due"]),
    ]);
    const state = rankState(ranks!, subs!.reduce((n, s) => n + s.monthly_cents, 0));
    await expect(page.getByTestId("rank")).toContainText(rankName(state.current));
    await expect(page.getByTestId("rank")).toContainText(`to ${rankName(state.next)}`);
  });

  test("the start date from Settings gives the right day, and the open gate offers to extend", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto("/settings/plan");
    await hydrated(page);
    // Put today a week past the first gate, with criteria open. Read from the plan: a retry finds it already extended.
    const { data: plan } = await admin.from("plan").select("phases").single();
    const phases = parsePhases(plan!.phases);
    const today = phases[0].end_day + 7;
    const days = planLength(phases);
    await page.getByLabel("Day 1", { exact: true }).fill(madridDate(Date.now() - (today - 1) * DAY));
    await page.getByRole("button", { name: "Save plan" }).click();
    await expect(page.getByText("Plan saved")).toBeVisible();

    await page.goto("/goals");
    await hydrated(page);
    const planDay = page.getByTestId("plan-day");
    await expect(planDay).toHaveText(`Day ${today} of ${days}`);
    const first = page.locator("[data-phase]").first();
    await expect(first).toHaveAttribute("aria-current", "step");
    await expect(page.locator("[data-rank]")).toHaveCount(28);
    await noViolations(page);
    await first.getByRole("button", { name: "14 days" }).click();
    await expect(planDay).toHaveText(`Day ${today} of ${days + 14}`);
  });

  test("each partner logs their own numbers with +1", async ({ page }) => {
    await signInAs(page, partnerEmail!);
    await page.goto("/goals");
    await hydrated(page);
    const doors = page.locator("[data-metric=doors]");
    const mine = doors.locator("[aria-live=polite]");
    const before = Number(await mine.textContent());
    for (let i = 0; i < 3; i++) await doors.getByRole("button", { name: "+1 door" }).click();
    await expect(mine).toHaveText(String(before + 3));
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(mine).toHaveText(String(before + 3));

    await page.goto("/settings/plan");
    await expect(page.getByTestId("owner-only")).toBeVisible();
  });

  test("an edit request gets its 48 hours and one click closes it", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/retainer`);
    await hydrated(page);
    await page.getByRole("button", { name: "Log a request" }).click();
    const form = page.getByRole("dialog", { name: "Log an edit request" });
    await form.getByLabel("What they asked for").fill("Change the opening hours");
    await form.getByRole("button", { name: "Log request" }).click();
    const row = page.getByTestId("edit-request");
    await expect(row).toContainText("47 h left");
    await row.getByRole("button", { name: "Done" }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByText("Done (1)")).toBeVisible();
    await noViolations(page);
  });

  test("a report is written, opened, read by the client, sent and logged", async ({ page, browser }) => {
    const month = `${madridDate(Date.now() - 32 * DAY).slice(0, 8)}01`;
    const { error } = await admin.from("monthly_reports").insert({ client_id: clientId, month, due_on: madridDate(), work_done: "- New photos", data: { visits: 120, prev_visits: 80, uptime_pct: 99.98 } });
    if (error) throw error;
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/retainer`);
    await hydrated(page);
    await page.getByTestId("report").getByRole("button", { name: "Prepare" }).click();
    const drawer = page.getByRole("dialog", { name: /^Report for/ });
    await drawer.getByLabel("What we suggest next").fill("Add the winter menu");
    await drawer.getByRole("button", { name: "Save and open the link" }).click();
    reportPath = new URL(await drawer.getByTestId("report-url").inputValue()).pathname;

    const context = await browser.newContext({ reducedMotion: "reduce" });
    const visitor = await context.newPage();
    await visitor.goto(reportPath);
    await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(visitor.getByText("40 more than last month")).toBeVisible();
    await expect(visitor.getByText("New photos")).toBeVisible();
    await expect(visitor.getByText("Add the winter menu")).toBeVisible();
    await noViolations(visitor);
    await visitor.goto(`/report/${"0".repeat(64)}`);
    await expect(visitor.getByText("This report is not available.")).toBeVisible();
    await context.close();

    await drawer.getByRole("button", { name: "I sent it" }).click();
    await expect(page.getByTestId("report")).toContainText("Sent");

    await page.goto("/approvals");
    await hydrated(page);
    await page.getByLabel("Client", { exact: true }).selectOption(name);
    const entry = page.getByTestId("approval");
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText("Monthly report sent");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    expect((await download).suggestedFilename()).toMatch(/^approvals-.*\.csv$/);
    await noViolations(page);
  });

  test("an alert shows on the Command Center and can be resolved", async ({ page }) => {
    const message = `${name}: test alert`;
    const { error } = await admin.from("alerts").insert({ rule: "e2e", severity: "critical", client_id: clientId, message, dedupe_key: `e2e:${run}` });
    if (error) throw error;
    await signInAs(page, ownerEmail!);
    const alert = page.locator("[data-panel=alerts] [data-severity]").filter({ hasText: message });
    await expect(alert).toHaveCount(1);
    await alert.getByRole("button", { name: `Resolve: ${message}` }).click();
    await expect(alert).toHaveCount(0);
    // Hidden at once on the page, so check that it was really saved.
    await expect
      .poll(async () => (await admin.from("alerts").select("resolved_at").eq("dedupe_key", `e2e:${run}`)).data?.every((a) => a.resolved_at), { timeout: 30_000 })
      .toBe(true);
    await page.reload();
    await hydrated(page);
    await expect(alert).toHaveCount(0);
  });
});
