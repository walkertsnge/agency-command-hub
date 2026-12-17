// Every 5 minutes (pg_cron). Site down -> critical alert via the sites trigger.
import { runJob } from "../_shared/job.ts";
import { runUptime } from "../_shared/monitors.ts";
import { jobEnv } from "../_shared/env.ts";

Deno.serve((req) =>
  runJob(req, jobEnv(), "monitor-uptime", ({ db, body }) =>
    runUptime(db, body, {
      uptimeRobotKey: Deno.env.get("UPTIMEROBOT_API_KEY") || undefined,
      // Tests may shorten the retry pause; never longer than the default 20 s.
      retryDelayMs: typeof body.retry_delay_ms === "number" ? Math.min(Math.max(body.retry_delay_ms, 0), 20_000) : undefined,
    }),
  ),
);
