// Weekly (pg_cron), and on demand from the hub with {"site_id": "..."}.
import { runJob } from "../_shared/job.ts";
import { runPagespeed } from "../_shared/monitors.ts";
import { jobEnv } from "../_shared/env.ts";

Deno.serve((req) =>
  runJob(req, jobEnv(), "monitor-pagespeed", ({ db, body }) => runPagespeed(db, body, { apiKey: Deno.env.get("PAGESPEED_API_KEY") || undefined })),
);
