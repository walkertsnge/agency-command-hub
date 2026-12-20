import { describe, expect, it, vi } from "vitest";
import { digestEmail, runDigest, type DigestContent } from "@/supabase/functions/_shared/digest";
import type { Db } from "@/supabase/functions/_shared/job";

const content: DigestContent = {
  date: "2027-01-11",
  mrr_cents: 29800,
  rank: { name: "Bronze", level: 3 },
  next_rank: { name: "Silver", level: 1, mrr_cents: 44500 },
  alerts: [{ severity: "critical", message: "Bar <b>Sol</b>: edit past 48 hours", link: "/clients/bar-sol/retainer" }],
  next_steps: [{ client: "Pools", action: "Call back", due: "2027-01-10", holder: "Ana", link: "/clients/pools" }],
};
const people = () => [
  { id: "u1", email: "one@example.com", name: "One Person" },
  { id: "u2", email: "two@example.com", name: null },
];
const fakeDb = () => {
  const rpc = vi.fn(async (name: string) => (name === "digest_claim" ? people() : name === "digest_content" ? content : null));
  return { db: { rpc } as unknown as Db, rpc };
};
const config = (f: unknown) => ({ apiKey: "k", from: "Hub <hub@example.com>", hubUrl: "https://hub.example.com/", fetch: f as typeof fetch });

describe("morning digest", () => {
  it("leads with the rank and escapes client text", () => {
    const m = digestEmail(content, "One Person", "https://hub.example.com/");
    expect(m.subject).toContain("1 to act on now");
    expect(m.text).toContain("Bronze 3, €298 a month. €147 to Silver 1.");
    expect(m.text).toContain("Pools: Call back (overdue), Ana");
    expect(m.html).not.toContain("<b>Sol</b>");
    expect(m.html).toContain('href="https://hub.example.com/clients/bar-sol/retainer"');
  });
  it("has no dead links before the hub has an address", () => {
    expect(digestEmail({ ...content, mrr_cents: null, alerts: [], next_steps: [] }, null, null).html).not.toContain("href=");
    expect(digestEmail(content, null, null).html).not.toContain("href=");
  });
  it("does nothing, and claims nobody, without an email service", async () => {
    const { db, rpc } = fakeDb();
    expect(await runDigest(db, null)).toMatchObject({ sent: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sends one email each, with a key that stops a repeat", async () => {
    const { db } = fakeDb();
    const f = vi.fn(async () => Response.json({ id: "x" }));
    expect(await runDigest(db, config(f))).toEqual({ sent: 2 });
    const calls = f.mock.calls as unknown as [string, RequestInit][];
    expect((calls[0][1].headers as Record<string, string>)["Idempotency-Key"]).toBe("digest-2027-01-11-u1");
    expect(JSON.parse(calls[1][1].body as string).to).toEqual(["two@example.com"]);
  });
  it("hands back only the person whose email was refused, and fails loudly", async () => {
    const { db, rpc } = fakeDb();
    const f = vi.fn().mockResolvedValueOnce(Response.json({ id: "x" })).mockResolvedValueOnce(new Response("", { status: 403 }));
    await expect(runDigest(db, config(f))).rejects.toThrow("1 of 2 emails failed: email service: HTTP 403");
    expect(rpc.mock.calls.filter(([n]) => n === "digest_release")).toEqual([["digest_release", { p_user: "u2" }]]);
  });
});
