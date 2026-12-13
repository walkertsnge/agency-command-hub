import { describe, expect, it } from "vitest";
import { ago, deployView, domainView, pagespeedView, sslView, uptimeView } from "@/lib/sites/format";

const now = new Date("2026-12-13T12:00:00Z");
const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000 + 3_600_000).toISOString();

describe("sites monitor display rules", () => {
  it("never invents a number: missing data reads No data yet", () => {
    expect(uptimeView({ uptime_status: null, uptime_detail: null }).label).toBe("No data yet");
    expect(sslView({ ssl_status: null, ssl_expires_at: null }, now).label).toBe("No data yet");
    expect(domainView({ domain_expires_at: null, domain_auto_renew: null }, now).label).toBe("No data yet");
    expect(pagespeedView(null).label).toBe("No data yet");
    expect(deployView(undefined).label).toBe("No data yet");
  });

  it("shows SSL unknown for domains outside this Cloudflare account", () => {
    expect(sslView({ ssl_status: "unknown", ssl_expires_at: null }, now)).toEqual({ tone: "neutral", label: "SSL unknown" });
  });

  it("colours expiry by the alert thresholds", () => {
    expect(sslView({ ssl_status: "active", ssl_expires_at: inDays(40) }, now).tone).toBe("ok");
    expect(sslView({ ssl_status: "active", ssl_expires_at: inDays(20) }, now).tone).toBe("warn");
    expect(sslView({ ssl_status: "active", ssl_expires_at: inDays(5) }, now).tone).toBe("danger");
    expect(domainView({ domain_expires_at: inDays(25), domain_auto_renew: true }, now).tone).toBe("warn");
    expect(domainView({ domain_expires_at: inDays(25), domain_auto_renew: false }, now)).toMatchObject({ tone: "danger" });
    expect(domainView({ domain_expires_at: inDays(25), domain_auto_renew: false }, now).label).toContain("auto-renew off");
    expect(pagespeedView(84).tone).toBe("warn");
    expect(pagespeedView(85).tone).toBe("ok");
  });

  it("labels uptime and deploys", () => {
    expect(uptimeView({ uptime_status: "down", uptime_detail: "HTTP 503" })).toEqual({ tone: "danger", label: "Down · HTTP 503" });
    expect(deployView("failure")).toEqual({ tone: "danger", label: "Failed" });
    expect(ago(new Date(now.getTime() - 25 * 60_000).toISOString(), now)).toBe("25 min ago");
  });
});
