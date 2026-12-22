# Setup

How to get the Agency Command Hub running from a fresh clone, and how each part is set up. To start from nothing, follow §1 to §5 in order; §4a to §4d set up the scheduled jobs, Stripe, the digest and backups. Everyday use is in `docs/USER_GUIDE.md`.

## 1. Prerequisites

- Node.js 24 and npm 11
- Git
- Docker Desktop: only to run the RLS tests locally. CI runs them without it.

The Supabase CLI and Wrangler are dev dependencies, so run them with `npx supabase …` and `npx wrangler …`.

## 2. Install

```bash
npm install
npx playwright install chromium
```

## 3. Environment

| File | Read by | Holds |
|---|---|---|
| `.env.local` | Next.js (`dev` and `build`) | `NEXT_PUBLIC_*` values, which are inlined into the browser bundle |
| `.dev.vars` | Wrangler (`preview`) and `next dev` via `initOpenNextCloudflareForDev` | Server-only secrets |
| `wrangler secret put` | the deployed Worker | Production secrets |
| `npx supabase secrets set` | Edge Functions | Secrets for webhooks and scheduled jobs |

Copy `.env.example` to `.env.local` and `.dev.vars.example` to `.dev.vars`, then fill them in. Both files are git-ignored.

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API → Project URL (`https://vockfoslybwmbytjhulj.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page → API Keys → **publishable** key (`sb_publishable_…`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page → **secret** key. Server and tests only, never `NEXT_PUBLIC_` |
| `SUPABASE_DB_URL` | Database → Connect → session pooler URI. On your laptop only: `npm run seed`, `npm run backup`, `npm run restore` and the RLS tests |
| `E2E_OWNER_EMAIL`, `E2E_PARTNER_EMAIL` | The two team addresses, so Playwright can sign in as each role |
| `CRON_SECRET`, `TOKEN_ENCRYPTION_KEY` | Generate with `openssl rand -base64 32`. `CRON_SECRET` goes in three places with the same value: `.dev.vars`/`wrangler secret put` (the hub's "Run PageSpeed now" buttons), `supabase secrets set` (the functions check it) and Vault (pg_cron sends it). See §4a |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → Custom. **Read-only** permissions: Account · Cloudflare Pages · Read; Account · Registrar: Domains · Read (only if domains are on Cloudflare Registrar); Account · Account Analytics · Read; Zone · Zone · Read; Zone · SSL and Certificates · Read. Account resources: this account only; zone resources: all zones in it |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → any zone's Overview → API → Account ID (also in the URL after `dash.cloudflare.com/`) |
| `UPTIMEROBOT_API_KEY` | UptimeRobot → Integrations & API → API → Main API key (read-only key also works). Optional: without it the uptime job checks each live URL itself |
| `PAGESPEED_API_KEY` | Google Cloud console → APIs & Services → enable PageSpeed Insights API → Credentials → API key, restricted to that API. Optional but avoids the anonymous quota |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ALLOW_LIVE` | Stripe dashboard, see §4b. Edge Function secrets only: the hub never reads them |
| `RESEND_API_KEY`, `DIGEST_FROM`, `HUB_URL` | The morning digest, see §4c. Edge Function secrets only |
| GitHub, Anthropic, Google, WhatsApp | Documented in the milestone that first uses each one (Phase 2) |

## 4. Supabase project

The hosted project is `agency-command-hub` (ref `vockfoslybwmbytjhulj`, region eu-west-3 Paris, free plan). Every migration in `supabase/migrations` has been applied to it.

### Starting from an empty project

Only needed for a new project, for example to rebuild after losing the old one. Creating a Supabase project is free on the free plan (two projects per account).

1. Create the project in the Supabase dashboard (region: Paris or Frankfurt). Fill in `.env.local` and `.dev.vars` from its pages (§3).
2. `npx supabase login`, then `npx supabase link --project-ref <ref>`.
3. `npx supabase db push`: applies every migration. The reference data comes with them.
4. `npm run seed -- --owner you@example.com`: checks the reference data is complete and invites the first owner. It never changes rows that exist, so it is safe to run again.
5. Set up sign-in (below), then sign in at `/login` with that address.
6. In the hub, Settings → Team: invite your partner. Settings → Plan: set Day 1.
7. When you need them: the scheduled jobs (§4a), Stripe (§4b), the digest (§4c).

To bring back data from a backup instead of starting empty, see `docs/BACKUPS.md`.

### Auth settings (dashboard → Authentication)

1. **URL Configuration**
   - Site URL: the live hub's address, `https://<hub address>`. For a local-only setup, use `http://localhost:3000`.
   - Redirect URLs: `https://<hub address>/**`, `http://localhost:3000/**` and `http://localhost:8787/**`. If an address is missing here, its sign-in links open the Site URL instead.
2. **Sign In / Providers → Email**: leave email enabled. Sign-up stays technically on, but the `on_auth_user_created` trigger rejects any address that isn't in `allowed_emails`.
3. Optional, recommended: by default a magic link only works in the browser that requested it (PKCE). To make links work across devices, change **Emails → Magic Link** to:
   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=magiclink">Sign in to Command Hub</a>
   ```

### Invite the team

Sign-up is invite-only. The first owner comes from `npm run seed -- --owner <email>`. After that the owner invites everyone else in **Settings → Team**. Each person then signs in at `/login` with a magic link, and their profile is created with the invited role.

On the Team page the owner can change roles and remove people. Removing someone ends their access but keeps their history (timeline, goals, approval log); inviting the same address again restores them. The database refuses to remove or demote the last owner, and an owner cannot remove themselves.

### Schema changes

Every change is a new file in `supabase/migrations`. Apply it with `npx supabase db push` (link the project first with `npx supabase link --project-ref vockfoslybwmbytjhulj`). After any schema change, regenerate types with `npm run db:types`; this needs `SUPABASE_ACCESS_TOKEN` from `npx supabase login`.

## 4a. Scheduled monitor jobs (M3)

No job runs on the Worker. `pg_cron` calls four Edge Functions through `pg_net`, sending `CRON_SECRET` in an `x-cron-secret` header (never the service key, which would sit readable in `net.http_request_queue`):

| Function | Schedule | Does |
|---|---|---|
| `monitor-uptime` | every 5 min | UptimeRobot status and 30-day %, else a HEAD/GET check of the live URL, retried once after 20 s. Down → critical `site_down` alert |
| `monitor-deploys` | every 10 min | Latest production and preview deployment per Pages project. Failed build → `deploy_failed` alert |
| `monitor-daily` | 04:15 UTC | Custom domain, SSL expiry (zones on this account, else "SSL unknown"), Registrar expiry, Web Analytics visits |
| `monitor-pagespeed` | Mondays 04:30 UTC | Mobile performance score for production sites (also on demand from the Sites tab) |

Alerts come from a trigger on `sites` (`private.evaluate_site_alerts`), so a check only records what it saw. Each run is logged in `job_runs` (kept 30 days) and shown under `/sites`.

One-time setup on the hosted project (each step needs the owner's go-ahead):

1. `npx supabase secrets set CRON_SECRET=… CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… UPTIMEROBOT_API_KEY=… PAGESPEED_API_KEY=…` (type them in your own terminal, never in chat).
2. `npx supabase functions deploy monitor-uptime monitor-deploys monitor-daily monitor-pagespeed` (JWT verification is off for these in `supabase/config.jsonc`; they check the secret themselves).
3. In the SQL editor, store the two values pg_cron needs in Vault:
   ```sql
   select vault.create_secret('https://vockfoslybwmbytjhulj.supabase.co', 'project_url');
   select vault.create_secret('<the same CRON_SECRET>', 'cron_secret');
   ```
   Until both exist, `private.invoke_job` does nothing, so the cron jobs are harmless before setup.

Locally: `npx supabase functions serve --env-file supabase/functions/.env` (git-ignored) with the same variables.

**Web Analytics:** Cloudflare's RUM GraphQL dataset (`rumPageloadEventsAdaptiveGroups`) is not in the public docs, so the daily job treats it as best effort: if the query fails, visits stay "No data yet". It will be confirmed against the real token. No API exposes the "exclude EU visitors" setting either, so the build checklist step "Web Analytics set to Enable globally" is the control.

## 4b. Stripe (M4, test mode)

Stripe is called only from Supabase Edge Functions:

| Function | Called by | Does |
|---|---|---|
| `stripe-webhook` | Stripe | Checks the signature, stores the event once by its ID, then books it |
| `stripe-checkout` | The proposal page | Opens the deposit payment or the SEPA direct debit for an accepted proposal |
| `stripe-reconcile` | pg_cron, daily 03:45 UTC | Books any event of the last three days that the webhook missed |

A second cron job (`stripe-pending`, every 5 minutes) retries stored events that failed. A live key or a live event is refused unless `STRIPE_ALLOW_LIVE` is `true`.

One-time setup. Do every step with the dashboard in **test mode**:

1. **Payment methods:** Settings → Payments → Payment methods. Turn on Cards and SEPA Direct Debit.
2. **Key:** Developers → API keys → Create restricted key. Give it Customers: Write, Checkout Sessions: Write and Events: Read, and leave the rest at None. If Stripe rejects a call, the `stripe-checkout` log names the missing permission.
3. **Webhook:** Developers → Webhooks → add a destination for your own account.
   - Payload: **Snapshot** (not Thin). API version: `2026-12-16.endive`, or the latest offered.
   - Events: `payment_intent.succeeded`, `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `mandate.updated`.
   - Endpoint URL: `https://vockfoslybwmbytjhulj.supabase.co/functions/v1/stripe-webhook`
4. **Secrets:** Supabase dashboard → Edge Functions → Secrets. Add `STRIPE_SECRET_KEY` (`rk_test_…`) and `STRIPE_WEBHOOK_SECRET` (`whsec_…`, shown on the webhook's page). Never paste them in chat.

No products or prices are needed: each checkout carries the proposal's own prices, IVA included.

**Factura numbers** are typed in by hand from Holded or Quipu, on `/revenue` or the client's Money tab.

## 4c. Goals, alerts, reports and the digest (M5)

| Job | Schedule | Does |
|---|---|---|
| `alerts` (SQL, no function) | every 10 min | Opens the week and today's goals, creates reports and reviews, runs every alert rule. Alerts also run when a client, touch, edit request, report or the plan changes |
| `monthly-reports` | 04:45 UTC | Adds visitors, top pages and referrers to reports that are still being written. Without a Web Analytics tag the report leaves them out |
| `digest` | 08:30 Madrid, summer and winter | Emails each partner their rank, the open alerts and the next steps |

`npx supabase functions deploy monthly-reports digest` (same `CRON_SECRET` as §4a). The rank thresholds are rows in `public.ranks`.

**Digest email.** It goes through [Resend](https://resend.com) and only to the two partners. Until a key exists the job does nothing.

1. Create an account, then API Keys → Create. Choose sending access only.
2. Supabase dashboard → Edge Functions → Secrets: `RESEND_API_KEY`. Never paste it in chat.
3. Without a verified domain, Resend delivers only to the account's own address. To reach both partners, verify the agency's domain in Resend and set `DIGEST_FROM`, for example `Command Hub <hub@your-domain>`.
4. Once the hub is deployed, set `HUB_URL` so the email can link to it.

## 4d. Errors, health and backups (M6)

- **Error log.** Server errors are caught by `instrumentation.ts` (`onRequestError`), and browser errors by the error pages and a listener in the hub layout. They go to `public.app_errors` through `log_app_error()`, which anyone may call, so it:
  - hides the tokens in intake, proposal and report links, and drops query strings;
  - groups repeats of the same error;
  - stops at 200 errors an hour.

  No outside service is involved. Errors show under Settings → Health, where "Mark fixed" closes them. Fixed errors are deleted after 30 days, and any error after 90.
- **Health** (Settings → Health, both roles):
  - every scheduled job, with its last run and result;
  - open errors;
  - database and file size against the free plan (500 MB and 1 GB);
  - once the hub is deployed, its requests today against the Workers free plan (100,000 a day). `monitor-deploys` reads these from Cloudflare every 10 minutes (the token needs Account Analytics · Read, as in §3).
- **Backups:** the free plan keeps none, so run `npm run backup` weekly. See `docs/BACKUPS.md`.

## 5. Run

| Command | What it does |
|---|---|
| `npm run dev` | `next dev` on http://localhost:3000 |
| `npm run preview` | OpenNext build, then the real Worker in workerd on http://localhost:8787. Run it before every deploy |
| `npm run deploy` | Builds and deploys to Cloudflare Workers. **Only when asked.** |
| `npm run check` | Type check, lint, unit tests |
| `npm run test:db` | RLS tests (needs `SUPABASE_DB_URL`; skipped without it) |
| `npm run seed` | Loads `supabase/seed.sql`. Adds what is missing, never overwrites. `-- --owner <email>` also invites the first owner |
| `npm run backup` | Saves all data and files to `backups/<date>/` (git-ignored). See `docs/BACKUPS.md` |
| `npm run restore -- <folder> --yes` | Puts a backup back |
| `npm run e2e` | Playwright. Reuses a running server or starts `next dev`. Set `E2E_BASE_URL=http://localhost:8787` to test the Worker |

## 5a. Going live (Cloudflare Workers + Access)

The hub runs as the Worker `agency-command-hub` on its workers.dev address, behind Cloudflare Access. People pass Access first, then the hub's own sign-in.

1. `npx wrangler login` in your own terminal, then `npm run deploy`. For a first deploy to a new account, set `"workers_dev": false` in `wrangler.jsonc` so the Worker has no public address until Access is on. Then set it back to `true`.
2. **Lock it:** open the Worker's Access settings in the dashboard, set Scope to **All traffic** (not "Previews only") and apply. That form offers only "Cloudflare account" and "Email domain". Never add a public domain such as gmail.com.
3. **Let the team in:** Zero Trust → Integrations → Identity providers → add **One-time PIN**. Then in Access controls → Applications → the hub, add an **Allow** policy that includes each person's email address.
4. **Keep client pages open:** the app that locks the Worker has no hostname, so it can't hold public paths. Create a second self-hosted app, `Hub client pages`, with the hub's address and these paths: `intake/*`, `proposal/*`, `report/*`, `_next/static/*` and `favicon.ico`. Give it one policy: action **Bypass**, include **Everyone**. Path apps apply before the Worker lock. Never leave a path empty, and never put Bypass on the main app. The last two paths are the styles, scripts and icon those pages load. Everything else stays locked, including `/styleguide`.
5. Add the address to Supabase (§4, Auth settings).
6. **Check from a private window:** `/login` and `/styleguide` must show the Access screen, and a client link must open with its styles.
7. Optional: `npx wrangler secret put CRON_SECRET` (same value as §4a) turns on the "run now" site check buttons.

Keep `preview_urls` off, so old versions never get an address of their own.

## 6. CI

`.github/workflows/ci.yml` runs on every push and pull request:

1. Type check, lint, unit tests.
2. Starts a local Supabase stack in Docker (all migrations applied, then `supabase/seed.sql`), then runs the database tests: RLS, including the `approval_log` UPDATE/DELETE rejection, team rules, the error log, the seed and a backup round trip.
3. Serves the monitor Edge Functions against that stack with a throwaway `CRON_SECRET` and checks the M3 downtime path end to end: a production site whose URL refuses connections gets a critical `site_down` alert from one `monitor-uptime` run.
4. Sends a signed Stripe event twice to the served `stripe-webhook` function (throwaway signing secret) and checks it is booked once. Nothing calls Stripe.
5. Creates throwaway owner and partner accounts on that local stack (`tests/e2e/global-setup.ts`, which refuses any non-local URL) and runs the whole Playwright suite against `next dev`. First, while the database is still empty, it opens every hub page and checks that each one says what is missing, with no errors or broken values. Then the signed-in acceptance flows of every milestone.

CI never touches the hosted database.

## 7. Decisions worth knowing

- **Middleware, not `proxy.ts`.** Next 16 runs `proxy.ts` on the Node runtime only, and `@opennextjs/cloudflare` 1.21 marks Node middleware on workerd as experimental and unsupported. So `middleware.ts` (Edge runtime, deprecated by Next but supported by OpenNext) does the session refresh, and nothing else.
- **Cache Components off.** OpenNext warns that they are not fully supported on Cloudflare yet. Every hub page is per-user and dynamic anyway.
- **No incremental cache and no R2 bucket.** Nothing is statically regenerated, so `open-next.config.ts` uses no cache override.
- **Worker size.** At M0 the bundle is 1.31 MiB gzipped (`wrangler deploy --dry-run`), under the free plan's 3 MiB.
- **Approval log** is append-only in three layers: no UPDATE/DELETE RLS policy, privileges revoked (including from `service_role`), and a trigger that raises for every role. A later result for an approval is a new row with `parent_id` set.
- **Public intake form without a service key.** The client has no login, so `/intake/[token]` talks to four SECURITY DEFINER functions (`intake_get`, `intake_save`, `intake_register_upload`, `intake_remove_upload`) that check the 64-hex token, its expiry and that it is not submitted. Anonymous users can read no table directly. Their uploads may only be INSERTed under `intake/<token>/` while the token is open (image and PDF extensions), and nothing in storage is readable without a signed URL.
- **Intake submit** fills missing client details (fiscal name, NIF, address, phone), moves a Won client to Building, writes the timeline and raises an alert.
- **Won needs a package** (database constraint). Deposit and SEPA mandate status are asked for on the way to Won; a missing mandate warns but does not block.
- **CSV export** prefixes cells that start with `= + - @` so client-supplied text cannot run as a spreadsheet formula.
