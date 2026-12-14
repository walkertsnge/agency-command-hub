import { describe, expect, it } from "vitest";
import { completeness, FIELDS, intakeDataSchema } from "@/lib/intake/schema";

describe("intakeDataSchema", () => {
  it("drops unknown keys, wrong types and bad choices, and trims to length", () => {
    const out = intakeDataSchema.parse({
      what_we_do: "Pools",
      password: "hunter2",
      review_permission: "true",
      email_on_domain: "maybe",
      nif: "B".repeat(100),
    });
    expect(out).toEqual({ what_we_do: "Pools", nif: "B".repeat(32) });
  });
});

describe("questions", () => {
  it("have unique keys, and every link question is a one-line url box", () => {
    const keys = FIELDS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of ["liked_site_1", "competitor_site_1", "instagram", "google_profile"]) {
      expect(FIELDS.find((f) => f.key === key)?.kind).toBe("url");
    }
  });
});

describe("completeness", () => {
  it("is 0 when empty and 100 when every counted question, 10 photos and a logo are in", () => {
    expect(completeness({}, { photos: 0, logos: 0 })).toBe(0);
    const all = Object.fromEntries(FIELDS.filter((f) => f.counts).map((f) => [f.key, f.kind === "check" ? true : f.kind === "choice" ? "yes" : "x"]));
    expect(completeness(all, { photos: 10, logos: 1 })).toBe(100);
    expect(completeness(all, { photos: 9, logos: 1 })).toBeLessThan(100);
  });
});
