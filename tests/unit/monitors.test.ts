import { describe, expect, it, vi } from "vitest";
import { certificateExpiry, hostnameOf, summariseDeployment, zoneCandidates } from "@/supabase/functions/_shared/cloudflare";
import { runJob, secretMatches, type Db, type SiteRow } from "@/supabase/functions/_shared/job";
import { runDeploys, runUptime } from "@/supabase/functions/_shared/monitors";
import { checkUrl, checkWithRetry, mapMonitorStatus, pagespeedMobile } from "@/supabase/functions/_shared/uptime";

const site = (over: Partial<SiteRow> = {}): SiteRow => ({
  id: crypto.randomUUID(),
  client_id: crypto.randomUUID(),
  kind: "production",
  label: null,
  provider: "cloudflare_pages",
  provider_project_id: "sol-pools",
  prod_url: "https://solpools.es",
  preview_url: null,
  domain: "solpools.es",
  zone_id: null,
  uptime_monitor_id: null,
  analytics_site_tag: null,
  status: "active",
  ...over,
});

function fakeDb(sites: SiteRow[]) {
  const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<void>>(async () => {});
  const update = vi.fn(async () => {});
  const db = { select: vi.fn(async () => sites), rpc, update, insert: vi.fn(async () => ({ id: "run" })) } as unknown as Db;
  return { db, rpc, update };
}

const respond = (status: number) => new Response(status === 204 ? null : "x", { status });

describe("checkUrl", () => {
  it("is up on 2xx/3xx and down on 4xx/5xx", async () => {
    expect((await checkUrl("https://a", { fetch: async () => respond(200) })).up).toBe(true);
    const down = await checkUrl("https://a", { fetch: async () => respond(503) });
    expect(down).toMatchObject({ up: false, status: 503, detail: "HTTP 503" });
  });

  it("falls back to GET when HEAD is refused", async () => {
    const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => respond(init?.method === "HEAD" ? 405 : 200));
    const r = await checkUrl("https://a", { fetch: f as unknown as typeof fetch });
    expect(r.up).toBe(true);
    expect(f.mock.calls.map((c) => c[1]?.method)).toEqual(["HEAD", "GET"]);
  });

  it("reports connection errors and timeouts as down", async () => {
    const refused = await checkUrl("https://a", { fetch: async () => Promise.reject(new TypeError("connection refused")) });
    expect(refused).toMatchObject({ up: false, status: null, detail: "connection refused" });
    const slow = await checkUrl("https://a", {
      timeoutMs: 5,
      fetch: (_u, init) =>
        new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })))),
    });
    expect(slow.detail).toBe("timed out");
  });

  it("retries once before calling a site down", async () => {
    let n = 0;
    const sleep = vi.fn(async () => {});
    const r = await checkWithRetry("https://a", { fetch: async () => respond(n++ === 0 ? 502 : 200), sleep, retryDelayMs: 1 });
    expect(r).toMatchObject({ up: true, retried: true });
    expect(sleep).toHaveBeenCalledOnce();
  });
});

describe("runUptime", () => {
  it("records down and up per site, and one failing site does not stop the rest", async () => {
    const down = site({ prod_url: "https://down.example" });
    const up = site({ prod_url: "https://up.example" });
    const broken = site({ prod_url: "https://broken.example" });
    const { db, rpc } = fakeDb([down, broken, up]);
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
      if (name === "monitor_record_uptime" && args.p_site === broken.id) throw new Error("db unavailable");
    });
    const fetchFake = (async (u: string | URL | Request) => respond(String(u).includes("down") || String(u).includes("broken") ? 503 : 200)) as typeof fetch;

    const summary = await runUptime(db, {}, { fetch: fetchFake, sleep: async () => {} });
    expect(summary).toMatchObject({ sites: 3, ok: 2, failed: 1 });
    const uptimeCalls = rpc.mock.calls.filter((c) => c[0] === "monitor_record_uptime").map((c) => c[1]);
    expect(uptimeCalls).toContainEqual({ p_site: down.id, p_up: false, p_detail: "HTTP 503" });
    expect(uptimeCalls).toContainEqual({ p_site: up.id, p_up: true, p_detail: null });
    expect(rpc).toHaveBeenCalledWith("monitor_job_error", { p_site: broken.id, p_job: "uptime", p_error: "db unavailable" });
  });

  it("uses UptimeRobot when the site has a monitor, and falls back to its own check when that fails", async () => {
    const watched = site({ uptime_monitor_id: "777" });
    const { db, rpc } = fakeDb([watched]);
    const calls: string[] = [];
    const fetchFake = (async (u: string | URL | Request) => {
      calls.push(String(u));
      if (String(u).endsWith("/monitors/777")) return Response.json({ status: "DOWN" });
      if (String(u).includes("/stats/uptime")) return Response.json({ uptime: 98.734 });
      return respond(200);
    }) as typeof fetch;
    await runUptime(db, {}, { uptimeRobotKey: "k", fetch: fetchFake });
    expect(rpc).toHaveBeenCalledWith("monitor_record_uptime", { p_site: watched.id, p_up: false, p_detail: "UptimeRobot reports down", p_uptime_pct: 98.73 });
    expect(calls.some((c) => c.startsWith("https://solpools.es"))).toBe(false);

    rpc.mockClear();
    await runUptime(db, {}, { uptimeRobotKey: "k", fetch: (async (u: string | URL | Request) => (String(u).includes("uptimerobot") ? respond(500) : respond(200))) as typeof fetch });
    expect(rpc).toHaveBeenCalledWith("monitor_record_uptime", { p_site: watched.id, p_up: true, p_detail: null });
  });

  it("maps UptimeRobot statuses", () => {
    expect(["UP", "DOWN", "LOOKS_DOWN", "PAUSED", "STARTED", undefined].map(mapMonitorStatus)).toEqual(["up", "down", "down", "paused", "unknown", "unknown"]);
  });
});

describe("Cloudflare helpers", () => {
  const deployment = {
    id: "d1",
    url: "https://d1.sol-pools.pages.dev",
    environment: "production" as const,
    created_on: "2026-12-13T10:00:00Z",
    latest_stage: { name: "deploy", status: "success" },
    deployment_trigger: { type: "github:push", metadata: { branch: "main", commit_hash: "abc123", commit_message: "Launch site\n\nlong body" } },
    aliases: ["https://sol-pools.pages.dev"],
  };

  it("summarises a deployment's status, branch and commit", () => {
    expect(summariseDeployment(deployment)).toMatchObject({ status: "success", branch: "main", commit_hash: "abc123", commit_message: "Launch site", alias: "https://sol-pools.pages.dev" });
    expect(summariseDeployment({ ...deployment, latest_stage: { name: "build", status: "failure" } }).status).toBe("failure");
    expect(summariseDeployment({ ...deployment, latest_stage: { name: "build", status: "active" } }).status).toBe("active");
  });

  it("records the latest production and preview deployment per project", async () => {
    const s = site();
    const { db, rpc } = fakeDb([s]);
    const fetchFake = (async (u: string | URL | Request) => {
      const env = new URL(String(u)).searchParams.get("env");
      const older = { ...deployment, id: "old", created_on: "2026-12-01T10:00:00Z" };
      const preview = { ...deployment, id: "p1", environment: "preview", deployment_trigger: { metadata: { branch: "new-hero" } } };
      return Response.json({ success: true, result: env === "production" ? [older, deployment] : [preview] });
    }) as typeof fetch;
    await runDeploys(db, {}, { token: "t", accountId: "acc", fetch: fetchFake });
    const call = rpc.mock.calls.find((c) => c[0] === "monitor_record_deploys")![1];
    expect(call.p_production).toMatchObject({ id: "d1", status: "success" });
    expect(call.p_preview).toMatchObject({ id: "p1", branch: "new-hero" });
  });

  it("finds the earliest expiry of active certificates covering the host", () => {
    const packs = [
      { status: "active", certificates: [{ hosts: ["solpools.es", "*.solpools.es"], expires_on: "2027-03-01T00:00:00Z" }] },
      { status: "active", certificates: [{ hosts: ["*.solpools.es"], expires_on: "2027-02-01T00:00:00Z" }] },
      { status: "expired", certificates: [{ hosts: ["solpools.es"], expires_on: "2026-01-01T00:00:00Z" }] },
    ];
    expect(certificateExpiry(packs, "solpools.es")).toBe("2027-03-01T00:00:00Z");
    expect(certificateExpiry(packs, "www.solpools.es")).toBe("2027-02-01T00:00:00Z");
    expect(certificateExpiry(packs, "a.b.solpools.es")).toBeNull();
  });

  it("derives zone candidates and hostnames", () => {
    expect(zoneCandidates("www.solpools.co.uk")).toEqual(["www.solpools.co.uk", "solpools.co.uk", "co.uk"]);
    expect(hostnameOf("SolPools.es/contact")).toBe("solpools.es");
    expect(hostnameOf("https://www.solpools.es/")).toBe("www.solpools.es");
    expect(hostnameOf("")).toBeNull();
  });

  it("raises a clear error when Cloudflare says no", async () => {
    const { db, rpc } = fakeDb([site()]);
    const fetchFake = (async () => Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }, { status: 403 })) as typeof fetch;
    const summary = await runDeploys(db, {}, { token: "bad", accountId: "acc", fetch: fetchFake });
    expect(summary.failed).toBe(1);
    expect(String(rpc.mock.calls.find((c) => c[0] === "monitor_job_error")![1].p_error)).toContain("10000: Authentication error");
  });
});

describe("PageSpeed and the job wrapper", () => {
  it("turns the 0-1 performance score into 0-100", async () => {
    const f = (async (u: string | URL | Request) => {
      expect(String(u)).toContain("strategy=mobile");
      return Response.json({ lighthouseResult: { categories: { performance: { score: 0.874 } } } });
    }) as typeof fetch;
    expect(await pagespeedMobile("https://solpools.es", "key", { fetch: f })).toBe(87);
  });

  it("refuses requests without the shared secret", async () => {
    const env = { supabaseUrl: "http://db", serviceKey: "svc", cronSecret: "s3cret" };
    const work = vi.fn(async () => ({}));
    const res = await runJob(new Request("http://f", { method: "POST", headers: { "x-cron-secret": "nope" } }), env, "job", work);
    expect(res.status).toBe(401);
    expect(work).not.toHaveBeenCalled();
    expect(secretMatches("s3cret", "s3cret")).toBe(true);
    expect(secretMatches("s3cre", "s3cret")).toBe(false);
    expect(secretMatches(null, "s3cret")).toBe(false);
    expect(secretMatches("anything", "")).toBe(false);
  });
});

describe("hub Worker usage", async () => {
  const { madridMidnight, workerUsage } = await import("@/supabase/functions/_shared/cloudflare");

  it("finds midnight in Madrid in winter and summer", () => {
    expect(madridMidnight(new Date("2026-12-21T10:00:00Z")).toISOString()).toBe("2026-12-20T23:00:00.000Z");
    expect(madridMidnight(new Date("2026-07-01T21:30:00Z")).toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(madridMidnight(new Date("2026-07-01T22:30:00Z")).toISOString()).toBe("2026-07-01T22:00:00.000Z");
  });

  it("adds up requests and errors, and gives up quietly on an API error", async () => {
    const ok = async () =>
      Response.json({ data: { viewer: { accounts: [{ workersInvocationsAdaptive: [
        { sum: { requests: 40, errors: 1 }, quantiles: { cpuTimeP99: 4200 } },
        { sum: { requests: 2, errors: 0 }, quantiles: { cpuTimeP99: 9100 } },
      ] }] } } });
    const usage = await workerUsage({ token: "t", accountId: "a", fetch: ok as typeof fetch }, "agency-command-hub", new Date("2026-12-20T23:00:00Z"));
    expect(usage).toMatchObject({ requests: 42, errors: 1, cpuP99Ms: 9.1 });

    const bad = async () => Response.json({ errors: [{ message: "no" }] });
    expect(await workerUsage({ token: "t", accountId: "a", fetch: bad as typeof fetch }, "x", new Date())).toBeNull();
  });
});
