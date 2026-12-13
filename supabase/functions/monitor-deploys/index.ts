// Every 10 minutes (pg_cron). Latest production and preview deployment per Pages project.
import { runJob } from "../_shared/job.ts";
import { runDeploys } from "../_shared/monitors.ts";
import { cloudflareConfig, jobEnv } from "../_shared/env.ts";

Deno.serve((req) => runJob(req, jobEnv(), "monitor-deploys", ({ db, body }) => runDeploys(db, body, cloudflareConfig())));
