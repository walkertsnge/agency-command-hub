import { describe, expect, it } from "vitest";
import { formatEur } from "@/lib/format";
import { splitBuild, splitGross, taxReserve, withIva } from "@/lib/money";

describe("IVA", () => {
  it("shows the Core build as €1,490 → €1,802.90 (M4 acceptance)", () => {
    const a = withIva(149000);
    expect(a).toEqual({ netCents: 149000, ivaCents: 31290, totalCents: 180290 });
    expect(formatEur(a.netCents)).toBe("€1,490");
    expect(formatEur(a.totalCents)).toBe("€1,802.90");
  });

  it("recovers net and IVA from what Stripe charged, for every package price", () => {
    for (const net of [79000, 9900, 149000, 14900, 290000, 34900, 29000, 24900, 74500, 39500]) {
      expect(splitGross(withIva(net).totalCents)).toEqual(withIva(net));
    }
  });

  it("keeps refunds negative on both parts", () => {
    expect(splitGross(-90145)).toEqual({ netCents: -74500, ivaCents: -15645, totalCents: -90145 });
  });
});

describe("50/50 build payments", () => {
  it("splits the Core build into two payments of €901.45", () => {
    const { deposit, balance } = splitBuild(149000);
    expect(deposit.totalCents).toBe(90145);
    expect(balance.totalCents).toBe(90145);
  });

  it("always adds up to the full price, also with odd cents", () => {
    for (let net = 148990; net < 149010; net++) {
      const { full, deposit, balance } = splitBuild(net);
      expect(deposit.netCents + balance.netCents).toBe(full.netCents);
      expect(deposit.ivaCents + balance.ivaCents).toBe(full.ivaCents);
      expect(deposit.totalCents + balance.totalCents).toBe(full.totalCents);
    }
  });
});

describe("tax reserve", () => {
  it("is unknown, not zero, before the first payment", () => {
    expect(taxReserve([], [])).toBeNull();
  });

  it("sets aside 41% of everything collected, minus what was moved", () => {
    expect(taxReserve([{ amount_cents: 74500 }, { amount_cents: 14900 }], [{ amount_cents: 30545 }])).toBe(6109);
  });

  it("goes down when a payment is refunded", () => {
    expect(taxReserve([{ amount_cents: 74500 }, { amount_cents: -74500 }], [])).toBe(0);
  });
});
