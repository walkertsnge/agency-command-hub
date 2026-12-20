// Daily (pg_cron), but only unsent reports without traffic need it. Visitors, top pages and referrers for the month.
import { runJob } from "../_shared/job.ts";
import { fillReports } from "../_shared/reports.ts";
import { cloudflareConfig, jobEnv } from "../_shared/env.ts";

Deno.serve((req) => runJob(req, jobEnv(), "monthly-reports", ({ db }) => fillReports(db, cloudflareConfig())));
