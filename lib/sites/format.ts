/** Pure display rules for the sites monitor. Missing data is always "No data yet", never a guess. */
import type { Status } from "@/components/ui/status-pill";

export const NO_DATA = "No data yet";

export function daysUntil(iso: string | null, now = new Date()) {
  if (!iso) return null;
  return Math.floor((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
}

export function ago(iso: string | null, now = new Date()) {
  if (!iso) return null;
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function uptimeView(s: { uptime_status: string | null; uptime_detail: string | null }): { tone: Status; label: string } {
  if (s.uptime_status === "up") return { tone: "ok", label: "Up" };
  if (s.uptime_status === "down") return { tone: "danger", label: s.uptime_detail ? `Down · ${s.uptime_detail}` : "Down" };
  return { tone: "neutral", label: NO_DATA };
}

export function deployView(status: string | null | undefined): { tone: Status; label: string } {
  switch (status) {
    case "success":
      return { tone: "ok", label: "Deployed" };
    case "failure":
      return { tone: "danger", label: "Failed" };
    case "active":
    case "queued":
      return { tone: "info", label: "Building" };
    case "canceled":
      return { tone: "neutral", label: "Canceled" };
    case "skipped":
      return { tone: "neutral", label: "Skipped" };
    default:
      return { tone: "neutral", label: NO_DATA };
  }
}

/** SSL: "SSL unknown" when the domain is not on this Cloudflare account (spec 6.6). */
export function sslView(s: { ssl_status: string | null; ssl_expires_at: string | null }, now = new Date()): { tone: Status; label: string } {
  if (s.ssl_status === "managed") return { tone: "ok", label: "pages.dev (managed)" };
  if (s.ssl_status === "unknown") return { tone: "neutral", label: "SSL unknown" };
  const d = daysUntil(s.ssl_expires_at, now);
  if (d === null) return { tone: "neutral", label: NO_DATA };
  return { tone: d <= 7 ? "danger" : d <= 21 ? "warn" : "ok", label: d < 0 ? "Expired" : `${shortDate(s.ssl_expires_at!)} · ${d} d` };
}

export function domainView(s: { domain_expires_at: string | null; domain_auto_renew: boolean | null }, now = new Date()): { tone: Status; label: string } {
  const d = daysUntil(s.domain_expires_at, now);
  if (d === null) return { tone: "neutral", label: NO_DATA };
  const tone: Status = d <= 7 || (d <= 30 && s.domain_auto_renew === false) ? "danger" : d <= 30 ? "warn" : "ok";
  return { tone, label: `${shortDate(s.domain_expires_at!)}${s.domain_auto_renew === false ? " · auto-renew off" : ""}` };
}

export function pagespeedView(score: number | null): { tone: Status; label: string } {
  if (score == null) return { tone: "neutral", label: NO_DATA };
  return { tone: score >= 85 ? "ok" : "warn", label: String(score) };
}
