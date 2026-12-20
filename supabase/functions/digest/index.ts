// At the digest time, 08:30 in Madrid (pg_cron). Goes only to the two partners.
import { runDigest } from "../_shared/digest.ts";
import { emailConfig, jobEnv } from "../_shared/env.ts";
import { runJob } from "../_shared/job.ts";

Deno.serve((req) => runJob(req, jobEnv(), "digest", ({ db }) => runDigest(db, emailConfig())));
