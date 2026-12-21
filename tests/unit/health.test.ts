import { describe, expect, it } from "vitest";
import { formatBytes, jobView, LIMITS, overall, scheduleLabel, scheduleMinutes, usage, type HealthSummary, type JobSummary } from "@/lib/health";

const now = new Date("2026-12-21T12:00:00Z");
const job = (over: Partial<JobSummary>): JobSummary => ({
  name: "monitor-uptime", schedule: "*/5 * * * *", active: true, cron_status: "succeeded", cron_at: "2026-12-21T11:58:00Z",
  cron_message: null, run_ok: true, run_at: "2026-12-21T11:58:05Z", run_detail: { ok: 1, sites: 1, failed: 0 }, ...over,
});

describe("health page", () => {
  it("reads the cron schedules the hub uses, in Madrid time", () => {
    expect(scheduleMinutes("*/5 * * * *")).toBe(5);
    expect(scheduleMinutes("15 4 * * *")).toBe(1440);
    expect(scheduleMinutes("30 4 * * 1")).toBe(10080);
    expect(scheduleLabel("*/15 * * * *", now)).toBe("Every 15 min");
    expect(scheduleLabel("15 4 * * *", now)).toBe("Daily 05:15");
    expect(scheduleLabel("30 4 * * 1", new Date("2026-07-01T00:00:00Z"))).toBe("Mondays 06:30");
  });

  it("says plainly how each job is doing", () => {
    expect(jobView(job({}), now)).toMatchObject({ label: "Site uptime", status: "ok", result: "OK" });
    expect(jobView(job({ run_ok: false, run_detail: { error: "Cloudflare 403" } }), now)).toMatchObject({ status: "danger", result: "Failed: Cloudflare 403" });
    expect(jobView(job({ run_at: "2026-12-21T10:00:00Z", cron_at: "2026-12-21T10:00:00Z" }), now).status).toBe("warn");
    expect(jobView(job({ run_detail: { ok: 0, sites: 1, failed: 1 } }), now).result).toBe("1 of 1 sites could not be checked");
    expect(jobView(job({ name: "digest", schedule: "*/15 * * * *", run_detail: { sent: 0, skipped: "No email service is connected" } }), now)).toMatchObject({ status: "info", result: "Waiting: No email service is connected" });
    expect(jobView(job({ run_at: null, cron_at: null, run_ok: null }), now)).toMatchObject({ status: "neutral", result: "Not run yet" });
    expect(jobView(job({ name: "alerts", schedule: "*/10 * * * *", run_at: null, run_ok: null, run_detail: null }), now).status).toBe("ok");
  });

  it("shows sizes and how close they are to the free plan", () => {
    expect(formatBytes(12 * 1024 * 1024)).toBe("12 MB");
    expect(formatBytes(3.4 * 1024 * 1024)).toBe("3.4 MB");
    expect(usage(50 * 1024 * 1024, LIMITS.databaseBytes)).toEqual({ pct: 10, status: "ok" });
    expect(usage(460 * 1024 * 1024, LIMITS.databaseBytes).status).toBe("danger");
  });

  it("leads with the most serious problem", () => {
    const h = { database_bytes: 1, errors_24h: 0 } as HealthSummary;
    expect(overall([jobView(job({}), now)], h)).toEqual({ status: "ok", text: "Everything is running" });
    expect(overall([jobView(job({}), now)], { ...h, errors_24h: 3 }).text).toBe("3 errors in the last 24 hours");
    expect(overall([jobView(job({ run_ok: false }), now)], { ...h, errors_24h: 3 }).status).toBe("danger");
  });
});
