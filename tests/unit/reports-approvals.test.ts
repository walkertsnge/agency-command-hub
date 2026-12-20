import { describe, expect, it, vi } from "vitest";
import { approvalFields, approvalLabel, fieldsText } from "@/lib/approvals";
import { publicReportSchema, readReportData, reportLines, reportMonth, slaView } from "@/lib/reports";
import { packageDraft } from "@/lib/proposals/schema";
import type { Db } from "@/supabase/functions/_shared/job";
import { fillReports, monthStart } from "@/supabase/functions/_shared/reports";

describe("monthly report", () => {
  it("drops malformed figures instead of guessing", () => {
    expect(readReportData({ uptime_pct: 99.9, visits: "many", top_pages: [{ path: "/", views: 3 }], referrers: null })).toEqual({
      uptime_pct: 99.9,
      visits: undefined,
      top_pages: [{ path: "/", views: 3 }],
      referrers: [],
    });
    expect(publicReportSchema.safeParse(null).success).toBe(false);
  });
  it("names the month and reads the work as lines", () => {
    expect(reportMonth("2027-01-01")).toBe("January 2027");
    expect(reportLines("- New photos\n\n• Opening hours\nMenu")).toEqual(["New photos", "Opening hours", "Menu"]);
  });
  it("counts the 48 hours down, then says how late it is", () => {
    const now = Date.parse("2027-01-10T12:00:00Z");
    const due = (h: number) => new Date(now + h * 3_600_000).toISOString();
    expect(slaView(due(30), now)).toEqual({ tone: "ok", label: "30 h left" });
    expect(slaView(due(12), now).tone).toBe("warn");
    expect(slaView(due(0.5), now).label).toBe("Under 1 h left");
    expect(slaView(due(-5), now)).toEqual({ tone: "danger", label: "5 h past 48 h" });
    expect(slaView(due(-72), now).label).toBe("3 days past 48 h");
  });
});

describe("report traffic job", () => {
  const report = { id: "r1", client_id: "c1", month: "2027-01-01", data: { uptime_pct: 100 } };
  const fake = (sites: unknown[]) => {
    const update = vi.fn(async () => {});
    const db = { select: vi.fn(async (q: string) => (q.startsWith("sites") ? sites : [report])), update } as unknown as Db;
    return { db, update };
  };
  const answer = (visits: number) => Response.json({ data: { viewer: { accounts: [{ total: [{ count: 9, sum: { visits } }], pages: [{ count: 5, dimensions: { requestPath: "/" } }], referrers: [{ count: 2, sum: { visits: 2 }, dimensions: { refererHost: "google.com" } }] }] } } });

  it("covers whole months, also across a year end", () => {
    expect(monthStart("2027-01-01", -1).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(monthStart("2026-12-01", 1).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
  it("adds visits, pages, referrers and the month before, and keeps the uptime", async () => {
    const { db, update } = fake([{ client_id: "c1", analytics_site_tag: "tag" }]);
    const f = vi.fn().mockResolvedValueOnce(answer(40)).mockResolvedValueOnce(answer(22));
    expect(await fillReports(db, { token: "t", accountId: "a", fetch: f })).toMatchObject({ filled: 1, failed: 0 });
    expect(update).toHaveBeenCalledWith("monthly_reports", "r1", {
      data: { uptime_pct: 100, visits: 40, prev_visits: 22, top_pages: [{ path: "/", views: 5 }], referrers: [{ host: "google.com", views: 2 }] },
    });
  });
  it("writes nothing without analytics or when Cloudflare refuses", async () => {
    const none = fake([]);
    expect(await fillReports(none.db, { token: "t", accountId: "a" })).toMatchObject({ filled: 0, without_analytics: 1 });
    const refused = fake([{ client_id: "c1", analytics_site_tag: "tag" }]);
    await fillReports(refused.db, { token: "t", accountId: "a", fetch: vi.fn(async () => Response.json({ errors: [{}] }, { status: 400 })) });
    expect(none.update).not.toHaveBeenCalled();
    expect(refused.update).not.toHaveBeenCalled();
  });
});

describe("approval log", () => {
  it("shows fields in words and marks only what was edited", () => {
    expect(approvalFields(null, { build_cents: 149000, package_id: "x", reason: null })).toEqual([{ key: "build_cents", name: "Build", before: null, after: "€1,490" }]);
    const edited = approvalFields({ text: "Hola", to: "Ana" }, { text: "Hola, Ana", to: "Ana" });
    expect(edited.map((f) => f.before)).toEqual(["Hola", null]);
    expect(fieldsText(edited)).toBe("Text: Hola, Ana (was Hola); To: Ana");
    expect(approvalLabel("pr_merged")).toBe("Pr merged");
  });
});

describe("page-only package", () => {
  it("has no monthly line and promises no edits or reports", () => {
    const d = packageDraft({ id: "p", key: "page_only", name: "Page only", build_cents: 179000, monthly_cents: 0, min_term_months: 0 });
    expect(d.items).toEqual([{ label: "Page only website", type: "build", cents: 179000 }]);
    expect(d.scope.join(" ")).not.toMatch(/edits|report/i);
  });
});
