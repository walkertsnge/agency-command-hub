import { describe, expect, it } from "vitest";


import { likePattern } from "@/lib/search/pattern";

describe("likePattern", () => {
  it("wraps plain text", () => {
    expect(likePattern("Marbella Pools")).toBe("%Marbella Pools%");
  });
  it("keeps Spanish letters and apostrophes", () => {
    expect(likePattern("Clínica O'Neill")).toBe("%Clínica O'Neill%");
  });
  it("strips PostgREST filter syntax and LIKE wildcards", () => {
    expect(likePattern("a,b),stage.eq.won%_")).toBe("%a b stage.eq.won%");
  });
});
