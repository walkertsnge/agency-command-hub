import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { formatEur } from "@/lib/format";
import { canSignIn, hydrated, signInAs } from "./auth-helpers";

/**
 * M4 acceptance: a proposal shows IVA correctly (€1,490 → €1,802.90), the client accepts it from
 * the public link, a person confirms Won, and the deposit and SEPA subscription paid through it
 * appear on /revenue and in MRR, once, even when Stripe sends the same event twice.
 * Stripe itself is not called: its events enter through the same two database functions the
 * webhook uses. The signed webhook is covered by tests/db/stripe-webhook-function.test.ts.
 */
const ownerEmail = process.env.E2E_OWNER_EMAIL;
const run = Date.now().toString(36);
const name = `E2E Money ${run}`;
const slug = name.toLowerCase().replace(/\s+/g, "-");
const customer = `cus_e2e${run}`;
const seconds = () => Math.floor(Date.now() / 1000);

let admin: SupabaseClient;
let link = "";

/** Stores and processes one Stripe event, as the webhook does. Returns false for a repeat. */
async function deliver(id: string, type: string, object: Record<string, unknown>) {
  const stored = await admin.rpc("stripe_store_event", { p_event: { id, type, created: seconds(), livemode: false, data: { object } } });
  if (stored.error) throw stored.error;
  if (!stored.data) return false;
  const processed = await admin.rpc("stripe_process_event", { p_event_id: id });
  if (processed.error) throw processed.error;
  return true;
}

test.describe.serial("M4: proposal, payments and revenue", () => {
  test.skip(!canSignIn || !ownerEmail, "needs SUPABASE_SERVICE_ROLE_KEY and E2E_OWNER_EMAIL (CI seeds them)");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "one run is enough"));
  test.setTimeout(120_000);

  test.beforeAll(async ({}, info) => {
    if (!canSignIn || info.project.name !== "desktop") return;
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { error } = await admin.from("clients").insert({ slug, business_name: name, vertical: "renovation", town: "Marbella", whatsapp: "+34600111222", stripe_customer_id: customer });
    if (error) throw error;
  });

  test("a Core proposal shows €1,802.90 with IVA and its link opens after review", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/money`);
    await hydrated(page);
    await page.getByRole("button", { name: "New proposal" }).click();
    const editor = page.getByRole("dialog", { name: "New proposal" });
    await editor.getByLabel("Package").selectOption({ label: "Core" });
    await expect(editor.getByTestId("proposal-preview")).toContainText("€1,802.90");
    await editor.getByRole("button", { name: "Save draft" }).click();

    const card = page.getByTestId("proposal");
    await expect(card).toContainText("Draft");
    await card.getByRole("button", { name: "Review and open link" }).click();
    await page.getByRole("dialog", { name: "Open the proposal link" }).getByRole("button", { name: "Open the link" }).click();
    await expect(card).toContainText("Sent");
    link = new URL(await card.getByTestId("proposal-url").inputValue()).pathname;
    expect(link).toMatch(/^\/proposal\/[a-f0-9]{64}$/);
  });

  test("the client reads and accepts without signing in; nothing moves to Won by itself", async ({ page }) => {
    await page.goto(link);
    await hydrated(page);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    const build = page.getByTestId("build-price");
    await expect(build).toContainText("€1,490.00");
    await expect(build).toContainText("€312.90");
    await expect(build).toContainText("€1,802.90");
    await expect(page.getByTestId("monthly-price")).toContainText("€180.29");
    await expect(page.getByText("minimum term of 12 months")).toBeVisible();

    await page.getByRole("button", { name: "Accept proposal" }).click();
    await expect(page.getByText("Write your full name to accept.")).toBeVisible();
    await page.getByLabel("Your full name").fill("Ana Ruiz");
    await page.getByRole("button", { name: "Accept proposal" }).click();
    await expect(page.getByTestId("next-steps")).toContainText("Two steps to get started");

    const { data } = await admin.from("clients").select("stage").eq("slug", slug).single();
    expect(data?.stage).toBe("proposal_sent");
  });

  test("an unknown proposal link shows no proposal", async ({ page }) => {
    await page.goto(`/proposal/${"0".repeat(64)}`);
    await expect(page.getByRole("button", { name: "Accept proposal" })).toHaveCount(0);
  });

  test("deposit and SEPA subscription land once on the Money tab, /revenue and MRR", async ({ page }) => {
    const { data: proposal } = await admin.from("proposals").select("id, client_id").eq("status", "accepted").eq("accepted_name", "Ana Ruiz").order("accepted_at", { ascending: false }).limit(1).single();
    const proposalId = proposal!.id as string;
    const paid = { id: `pi_e2e${run}`, customer, currency: "eur", amount_received: 90_145, metadata: { kind: "deposit", proposal_id: proposalId } };
    expect(await deliver(`evt_e2e${run}_pi`, "payment_intent.succeeded", paid)).toBe(true);
    expect(await deliver(`evt_e2e${run}_pi`, "payment_intent.succeeded", paid)).toBe(false);
    const subscription = {
      id: `sub_e2e${run}`,
      customer,
      status: "trialing",
      start_date: seconds(),
      trial_end: seconds() + 30 * 86_400,
      ended_at: null,
      default_payment_method: "pm_sepa",
      payment_settings: { payment_method_types: ["sepa_debit"] },
      metadata: { kind: "retainer", proposal_id: proposalId, min_term_months: "12" },
      items: { data: [{ quantity: 1, price: { unit_amount: 18_029, recurring: { interval: "month", interval_count: 1 } } }] },
    };
    expect(await deliver(`evt_e2e${run}_sub`, "customer.subscription.created", subscription)).toBe(true);

    await page.goto(link);
    await expect(page.getByTestId("next-steps")).toContainText("All set. We can start.");

    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/money`);
    await hydrated(page);
    const facts = page.getByTestId("money-facts");
    await expect(facts).toContainText("€149/mo");
    await expect(facts).toContainText("balance €901.45");
    const payments = page.getByTestId("payments-table");
    await expect(payments.getByRole("row").filter({ hasText: "Stripe" })).toHaveCount(1);
    await expect(payments).toContainText("€745.00");
    await expect(payments).toContainText("€156.45");

    const factura = payments.getByLabel("Factura number");
    await factura.fill("F-2026-001");
    await factura.press("Enter");
    await expect.poll(async () => (await admin.from("payments").select("factura_number").eq("stripe_object_id", paid.id).single()).data?.factura_number).toBe("F-2026-001");

    await page.getByTestId("confirm-won").getByRole("button", { name: "Confirm Won" }).click();
    await page.getByRole("dialog", { name: `Move ${name}` }).getByRole("button", { name: "Move to Won", exact: true }).click();
    await expect(page.getByTestId("confirm-won")).toHaveCount(0);

    const { data: subs } = await admin.from("subscriptions").select("monthly_cents").in("status", ["active", "trialing", "past_due"]);
    await page.goto("/revenue");
    await hydrated(page);
    await expect(page.getByRole("figure").filter({ hasText: "MRR" }).first()).toContainText(formatEur(subs!.reduce((n, s) => n + s.monthly_cents, 0)));
    const { data: paidRows } = await admin.from("payments").select("amount_cents");
    const totalRevenue = formatEur(paidRows!.reduce((n, p) => n + p.amount_cents, 0));
    await expect(page.getByRole("figure").filter({ hasText: "Total revenue" })).toContainText(totalRevenue);
    const row = page.getByTestId("payments-table").getByRole("row").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("€901.45");
    await expect(page.getByTestId("outstanding-table").getByRole("row").filter({ hasText: name })).toContainText("€901.45");
    await expect(page.getByText("Stripe test mode")).toBeVisible();
  });

  test("a bank transfer is recorded by hand and the tax reserve follows transfers", async ({ page }) => {
    await signInAs(page, ownerEmail!);
    await page.goto(`/clients/${slug}/money`);
    await hydrated(page);
    await page.getByRole("button", { name: "Record payment" }).click();
    const form = page.getByRole("dialog", { name: "Record payment" });
    await form.getByLabel("For").selectOption("balance");
    await form.getByLabel("Amount received, IVA included, €").fill("901.45");
    await form.getByRole("button", { name: "Record payment" }).click();
    await expect(page.getByTestId("payments-table").getByRole("row").filter({ hasText: "Recorded by hand" })).toContainText("€745.00");
    await expect(page.getByTestId("money-facts")).not.toContainText("balance €901.45");

    await page.goto("/revenue");
    await hydrated(page);
    const reserve = page.getByTestId("tax-reserve");
    await expect(reserve).toContainText("A guide, not tax advice");
    await expect(page.getByTestId("outstanding-table").getByRole("row").filter({ hasText: name })).toHaveCount(0);
    await reserve.getByRole("button", { name: "Record transfer" }).click();
    const transfer = page.getByRole("dialog", { name: "Record a reserve transfer" });
    await transfer.getByLabel("Amount moved, €").fill("100");
    await transfer.getByRole("button", { name: "Record transfer" }).click();
    await expect(transfer).toBeHidden();
    await expect.poll(async () => (await admin.from("reserve_transfers").select("id").eq("amount_cents", 10_000)).data?.length ?? 0).toBeGreaterThan(0);
  });
});
