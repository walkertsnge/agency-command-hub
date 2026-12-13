import { describe, expect, it } from "vitest";
import { cadence, slugify, whatsappLink } from "@/lib/pipeline";

describe("slugify", () => {
  it("strips accents, apostrophes and punctuation", () => {
    expect(slugify("Clínica Dr. O'Neill")).toBe("clinica-dr-oneill");
    expect(slugify("  Costa Pools & Spas S.L. ")).toBe("costa-pools-spas-s-l");
    expect(slugify("!!!")).toBe("client");
  });
});

describe("cadence", () => {
  const start = "2026-12-01T10:00:00Z";
  const at = (days: number) => new Date(start).getTime() + days * 86_400_000;
  it("asks for the first touch on day 0, then days 3 and 7", () => {
    expect(cadence(start, 0, at(0)).nextDue).toBe("2026-12-01T10:00:00.000Z");
    expect(cadence(start, 1, at(1)).nextDue).toBe("2026-12-04T10:00:00.000Z");
    expect(cadence(start, 2, at(4)).nextDue).toBe("2026-12-08T10:00:00.000Z");
  });
  it("prompts to park after the third touch or 10 days", () => {
    expect(cadence(start, 3, at(5)).shouldPark).toBe(true);
    expect(cadence(start, 1, at(10)).shouldPark).toBe(true);
    expect(cadence(start, 2, at(9)).shouldPark).toBe(false);
  });
});

describe("whatsappLink", () => {
  it("keeps digits only and encodes the message", () => {
    expect(whatsappLink("+34 600 00 00 00", "Hola & bye")).toBe("https://wa.me/34600000000?text=Hola%20%26%20bye");
  });
});
