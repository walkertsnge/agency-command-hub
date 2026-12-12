import { describe, expect, it } from "vitest";
import { can, OWNER_ONLY } from "@/lib/auth/roles";

describe("role capabilities", () => {
  it("gives the owner every owner-only capability", () => {
    for (const capability of OWNER_ONLY) expect(can("owner", capability)).toBe(true);
  });

  it("gives the partner none of them", () => {
    for (const capability of OWNER_ONLY) expect(can("partner", capability)).toBe(false);
  });

  it("denies a missing role", () => {
    expect(can(null, "manage_integrations")).toBe(false);
    expect(can(undefined, "delete_records")).toBe(false);
  });
});
