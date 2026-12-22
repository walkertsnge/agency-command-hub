import { describe, expect, it } from "vitest";
import { averageBuild, collectedByMonth, lifetimeValue, monthsTo, mrrByMonth, outstanding, splitTotal, type PaymentLike, type SubscriptionLike } from "@/lib/money-view";
import { parseEuros } from "@/lib/format";
import { packageDraft, proposalSchema, totals } from "@/lib/proposals/schema";

const NOW = Date.parse("2027-02-10T12:00:00Z");
const pay = (kind: PaymentLike["kind"], net: number, iva: number, paid_at: string): PaymentLike => ({ kind, amount_cents: net, iva_cents: iva, paid_at });
const sub = (over: Partial<SubscriptionLike> = {}): SubscriptionLike => ({ monthly_cents: 14_900, status: "active", started_at: "2026-12-20T10:00:00Z", canceled_at: null, ...over });

describe("splitTotal", () => {
  it("adds build and retainer, and stays empty without payments", () => {
    expect(splitTotal({ buildCents: 74_500, retainerCents: 14_900 })).toBe(89_400);
    expect(splitTotal({ buildCents: 0, retainerCents: 0 })).toBe(0);
    expect(splitTotal(null)).toBeNull();
  });
});

describe("outstanding", () => {
  it("owes both halves with IVA until they are paid, and a refunded deposit again", () => {
    expect(outstanding(149_000, [])).toEqual({ depositGross: 90_145, balanceGross: 90_145, totalGross: 180_290 });
    const deposit = pay("deposit", 74_500, 15_645, "2027-01-05T00:00:00Z");
    expect(outstanding(149_000, [deposit])).toEqual({ depositGross: 0, balanceGross: 90_145, totalGross: 90_145 });
    expect(outstanding(149_000, [deposit, pay("deposit", -74_500, -15_645, "2027-01-06T00:00:00Z")]).depositGross).toBe(90_145);
  });
  it("is not reduced by retainer payments or made negative by an overpayment", () => {
    expect(outstanding(149_000, [pay("retainer", 14_900, 3_129, "2027-01-05T00:00:00Z")]).totalGross).toBe(180_290);
    expect(outstanding(149_000, [pay("deposit", 200_000, 42_000, "2027-01-05T00:00:00Z")]).totalGross).toBe(90_145);
  });
});

describe("by month", () => {
  it("lists every month from the first row to now, across a year end", () => {
    expect(monthsTo("2026-11-30T22:30:00Z", NOW)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(monthsTo("2026-11-30T23:30:00Z", NOW)[0]).toBe("2026-12"); // already December in Madrid
    expect(monthsTo("2024-01-01T12:00:00Z", NOW)).toHaveLength(12);
  });
  it("splits what was collected into build and retainer, refunds taken off", () => {
    expect(
      collectedByMonth([pay("deposit", 74_500, 15_645, "2027-01-05T00:00:00Z"), pay("retainer", 14_900, 3_129, "2027-02-01T00:00:00Z"), pay("deposit", -10_000, -2_100, "2027-02-02T00:00:00Z")], NOW),
    ).toEqual([
      { month: "2027-01", buildCents: 74_500, retainerCents: 0 },
      { month: "2027-02", buildCents: -10_000, retainerCents: 14_900 },
    ]);
    expect(collectedByMonth([], NOW)).toEqual([]);
  });
  it("counts a retainer from its start until the month it ends", () => {
    const rows = mrrByMonth([sub(), sub({ monthly_cents: 9_900, status: "canceled", canceled_at: "2027-01-20T00:00:00Z" }), sub({ status: "incomplete" })], NOW);
    expect(rows).toEqual([
      { month: "2026-12", cents: 24_800 },
      { month: "2027-01", cents: 14_900 },
      { month: "2027-02", cents: 14_900 },
    ]);
    expect(mrrByMonth([sub({ status: "incomplete" })], NOW)).toEqual([]);
  });
});

describe("no rows is unknown, not zero", () => {
  it("returns null", () => {
    expect(lifetimeValue([])).toBeNull();
    expect(averageBuild([])).toBeNull();
    expect(averageBuild([149_000, 0, 79_000])).toBe(114_000);
  });
});

describe("parseEuros", () => {
  it("reads both decimal marks and thousands", () => {
    for (const [text, cents] of [["1802.90", 180_290], ["1.802,90", 180_290], ["€1,802.90", 180_290], ["1.490", 149_000], ["1490", 149_000], ["99,5", 9_950], ["-100", -10_000], ["1 490 €", 149_000]] as const)
      expect(parseEuros(text), text).toBe(cents);
  });
  it("refuses anything else", () => {
    for (const text of ["", "abc", "12.34.5", "1,2,3", "1e5", "--5"]) expect(parseEuros(text), text).toBeNull();
  });
});

describe("proposal rules", () => {
  const core = { id: crypto.randomUUID(), key: "core", name: "Core", build_cents: 149_000, monthly_cents: 14_900, min_term_months: 12 };
  const draft = packageDraft(core);
  const input = { clientId: crypto.randomUUID(), packageId: core.id, items: draft.items, scope: draft.scope, minTermMonths: 12, retainerStartsOn: null };

  it("starts from the package and adds up discounts", () => {
    expect(totals([...draft.items, { label: "Discount", type: "build", cents: -10_000 }])).toEqual({ buildCents: 139_000, monthlyCents: 14_900 });
    expect(proposalSchema.safeParse(input).success).toBe(true);
  });
  it("refuses a discount larger than the price, and an empty proposal", () => {
    expect(proposalSchema.safeParse({ ...input, items: [...draft.items, { label: "Discount", type: "build", cents: -200_000 }] }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...input, items: [] }).success).toBe(false);
  });
});
