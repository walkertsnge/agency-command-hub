import "server-only";
import type { SiteCardView } from "@/components/sites/site-cards";
import { deploysOf, monitorErrorsOf, type SiteRow } from "./queries";

/** Only the fields the browser needs; nothing secret lives on a site row, but keep it lean. */
export function toCardView(s: SiteRow): SiteCardView {
  const { production, preview } = deploysOf(s);
  return {
    id: s.id,
    kind: s.kind,
    phase: s.phase,
    design_url: s.design_url,
    label: s.label,
    provider_project_id: s.provider_project_id,
    production_branch: s.production_branch,
    repo_url: s.repo_url,
    prod_url: s.prod_url,
    domain: s.domain,
    uptime_monitor_id: s.uptime_monitor_id,
    analytics_site_tag: s.analytics_site_tag,
    uptime_status: s.uptime_status,
    uptime_detail: s.uptime_detail,
    uptime_pct_30d: s.uptime_pct_30d,
    uptime_checked_at: s.uptime_checked_at,
    ssl_status: s.ssl_status,
    ssl_expires_at: s.ssl_expires_at,
    domain_expires_at: s.domain_expires_at,
    domain_auto_renew: s.domain_auto_renew,
    pagespeed_mobile: s.pagespeed_mobile,
    pagespeed_at: s.pagespeed_at,
    visits_30d: s.visits_30d,
    analytics_excludes_eu: s.analytics_excludes_eu,
    production,
    preview,
    errors: monitorErrorsOf(s),
  };
}
