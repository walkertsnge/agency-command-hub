import type { Status } from "@/components/ui/status-pill";

// Free-plan limits, as checked in December 2026: Supabase (billing page: database 500 MB, storage 1 GB)
// and Cloudflare Workers Free (100,000 requests a day, 10 ms CPU per request).
export const LIMITS = {
  databaseBytes: 500 * 1024 * 1024,
  storageBytes: 1024 * 1024 * 1024,
  workerRequestsPerDay: 100_000,
  workerCpuMs: 10,
} as const;

export type JobSummary = {
  name: string;
  schedule: string;
  active: boolean | null;
  cron_status: string | null;
  cron_at: string | null;
  cron_message: string | null;
  run_ok: boolean | null;
  run_at: string | null;
  run_detail: Record<string, unknown> | null;
};

export type HealthSummary = {
  checked_at: string;
  jobs: JobSummary[];
  function_runs_today: number;
  function_failures_today: number;
  failed_calls_24h: number | null;
  errors_open: number;
  errors_24h: number;
  database_bytes: number;
  storage_bytes: number | null;
  metrics: { worker?: { requests: number; errors: number; cpuP99Ms: number | null; updated_at: string } };
};

const JOB_LABELS: Record<string, string> = {
  "monitor-uptime": "Site uptime",
  "monitor-deploys": "Deploys and hub requests",
  "monitor-daily": "Domains, SSL and visits",
  "monitor-pagespeed": "PageSpeed scores",
  "stripe-pending": "Retry Stripe payments",
  "stripe-reconcile": "Stripe catch-up",
  alerts: "Alerts and goals",
  "monthly-reports": "Monthly reports",
  digest: "Morning email",
  "job-runs-cleanup": "Tidy job history",
  "app-errors-cleanup": "Tidy error log",
};

export const jobLabel = (name: string) => JOB_LABELS[name] ?? name;

/** How often a cron schedule runs, in minutes, for the five shapes the hub uses. null when unknown. */
export function scheduleMinutes(schedule: string): number | null {
  const [min, hour, dom, mon, dow] = schedule.trim().split(/\s+/);
  if ([dom, mon].some((f) => f !== "*")) return null;
  const every = /^\*\/(\d+)$/.exec(min ?? "");
  if (every && hour === "*" && dow === "*") return Number(every[1]);
  if (/^\d+$/.test(min ?? "") && /^\d+$/.test(hour ?? "")) return dow === "*" ? 1440 : /^\d$/.test(dow ?? "") ? 10080 : null;
  return null;
}

/** "Every 5 min", "Daily 05:15", "Mondays 05:30" in Madrid time (cron runs in UTC). */
export function scheduleLabel(schedule: string, now = new Date()): string {
  const minutes = scheduleMinutes(schedule);
  if (minutes == null) return schedule;
  if (minutes < 60) return `Every ${minutes} min`;
  const [min, hour, , , dow] = schedule.trim().split(/\s+/);
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(hour), Number(min)));
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(utc);
  if (minutes === 1440) return `Daily ${time}`;
  const day = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][Number(dow)];
  return `${day} ${time}`;
}

export type JobView = { name: string; label: string; schedule: string; status: Status; result: string; lastRun: string | null };

/** One line per scheduled job: did its last run work, and is it running on time? */
export function jobView(job: JobSummary, now = new Date()): JobView {
  const base = { name: job.name, label: jobLabel(job.name), schedule: scheduleLabel(job.schedule, now) };
  const lastRun = [job.run_at, job.cron_at].filter(Boolean).sort().at(-1) ?? null;
  const detail = job.run_detail ?? {};

  if (job.active === false) return { ...base, status: "neutral", result: "Paused", lastRun };
  if (job.run_ok === false) return { ...base, status: "danger", result: `Failed: ${String(detail.error ?? "no message")}`.slice(0, 160), lastRun };
  if (job.cron_status === "failed") return { ...base, status: "danger", result: `Failed: ${job.cron_message ?? "no message"}`.slice(0, 160), lastRun };
  if (!lastRun) return { ...base, status: "neutral", result: "Not run yet", lastRun };

  const every = scheduleMinutes(job.schedule);
  if (every != null && now.getTime() - new Date(lastRun).getTime() > Math.max(every * 3, every + 30) * 60_000) {
    return { ...base, status: "warn", result: "Late: has not run when expected", lastRun };
  }
  const failed = Number(detail.failed ?? 0);
  if (failed > 0) {
    const of = Number(detail.sites ?? 0);
    return { ...base, status: "warn", result: of ? `${failed} of ${of} sites could not be checked` : `${failed} items failed`, lastRun };
  }
  const skipped = typeof detail.skipped === "string" ? detail.skipped : typeof detail.note === "string" ? detail.note : null;
  if (skipped) return { ...base, status: "info", result: `Waiting: ${skipped}`, lastRun };
  return { ...base, status: "ok", result: "OK", lastRun };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Share of a limit, and whether it needs attention (warn from 70%, danger from 90%). */
export function usage(used: number, limit: number): { pct: number; status: Status } {
  const pct = Math.min(100, Math.round((used / limit) * 1000) / 10);
  return { pct, status: pct >= 90 ? "danger" : pct >= 70 ? "warn" : "ok" };
}

/** The headline: everything fine, or the most serious thing to look at. */
export function overall(jobs: JobView[], h: HealthSummary): { status: Status; text: string } {
  const failing = jobs.filter((j) => j.status === "danger");
  if (failing.length) return { status: "danger", text: `${failing.length} scheduled ${failing.length === 1 ? "job is" : "jobs are"} failing` };
  const db = usage(h.database_bytes, LIMITS.databaseBytes);
  if (db.status === "danger") return { status: "danger", text: "The database is nearly full" };
  if (h.errors_24h > 0) return { status: "warn", text: `${h.errors_24h} ${h.errors_24h === 1 ? "error" : "errors"} in the last 24 hours` };
  const late = jobs.filter((j) => j.status === "warn");
  if (late.length) return { status: "warn", text: `${late.length} ${late.length === 1 ? "job needs" : "jobs need"} a look` };
  return { status: "ok", text: "Everything is running" };
}
