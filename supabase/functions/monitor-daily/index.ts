// Daily (pg_cron). Custom domains, SSL expiry, Registrar expiry, Web Analytics.
import { runJob } from "../_shared/job.ts";
import { runDaily } from "../_shared/monitors.ts";
import { cloudflareConfig, jobEnv } from "../_shared/env.ts";

Deno.serve((req) => runJob(req, jobEnv(), "monitor-daily", ({ db, body }) => runDaily(db, body, cloudflareConfig())));
