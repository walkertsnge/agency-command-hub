import { describe, expect, it } from "vitest";
import { formatDeltaPct, formatEur, formatEurExact } from "@/lib/format";

describe("formatEur", () => {
  it("formats whole euros without decimals, en-IE grouping", () => {
    expect(formatEur(149000)).toBe("€1,490");
    expect(formatEur(9900)).toBe("€99");
    expect(formatEur(0)).toBe("€0");
  });

  it("keeps cents when present (Core build incl. 21% IVA)", () => {
    expect(formatEur(180290)).toBe("€1,802.90");
  });

  it("formats exact amounts with two decimals", () => {
    expect(formatEurExact(149000)).toBe("€1,490.00");
  });
});

describe("formatDeltaPct", () => {
  it("shows signed change and nothing without a baseline", () => {
    expect(formatDeltaPct(110, 100)).toBe("+10%");
    expect(formatDeltaPct(90, 100)).toBe("−10%");
    expect(formatDeltaPct(100, 100)).toBe("0%");
    expect(formatDeltaPct(5, 0)).toBeNull();
    expect(formatDeltaPct(5, null)).toBeNull();
  });
});
