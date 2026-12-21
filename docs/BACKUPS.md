# Backups

## What Supabase keeps, and what it does not

The hub runs on Supabase's **free plan**, which keeps **no backups you can restore**. Daily backups start on the Pro plan, which keeps seven days of them. Point-in-time recovery is a paid add-on on top of that. Source: Supabase's [Database Backups](https://supabase.com/docs/guides/platform/backups) page, checked December 2026.

So the hub backs itself up with its own script, to your laptop.

What is already safe without a backup:

- **The structure:** every table, rule and function is in `supabase/migrations` in Git.
- **The reference data:** packages, the plan, the checklist and the ranks are in `supabase/seed.sql`.
- **Client websites:** each one has its own repository and its own Cloudflare Pages project.
- **Payments made through Stripe:** Stripe keeps its own record of every payment and subscription, so they can always be checked there. The hub's own rows still need the backup; manual payments exist only in the hub.

What needs the backup: clients, contacts, the timeline, intake answers, proposals, goals, reports, alerts, the approval log, and uploaded files (logos, photos, documents).

## Making a backup

Once a week, and before any big change:

```bash
npm run backup
```

It needs these in `.env.local` (see `docs/SETUP.md` §3):

- `SUPABASE_DB_URL` for the data;
- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the files.

It writes a new folder, `backups/<date and time>/`:

| File | Holds |
|---|---|
| `data.sql` | Every row of every table, and the email and ID of each sign-in account. Read in one consistent moment. |
| `files/` | Every uploaded file, in the same folders as in Supabase Storage. |

**The folder holds client data.** `backups/` is git-ignored, so it never reaches GitHub. Copy it to a private place off the laptop, such as an encrypted USB stick or a private cloud folder, and keep the last few.

## Restoring

Into the same project, after data was lost or damaged:

```bash
npm run restore -- backups/<folder> --yes
```

Into a new project, for example if the old one is gone:

1. Create the project and apply the migrations, as in `docs/SETUP.md` §4. Skip the seed: the backup carries the reference data.
2. Point `SUPABASE_DB_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` at the new project.
3. Run `npm run restore -- backups/<folder> --yes`.
4. Set up the scheduled jobs and secrets again (`docs/SETUP.md` §4a–4c). Secrets are never in a backup.
5. Everyone signs in again with a new link.

**What a restore does:**

- It replaces the rows of every table with the backup's rows.
- It runs in one transaction, so it either fully works or changes nothing.
- Triggers are off while it runs, so it raises no alerts and writes nothing new on the timeline.
- The **approval log** only gains the backup's rows: it is append-only even here.
- It puts every saved file back, overwriting files of the same name.

Without `--yes`, it only says what it would replace.

**Tested:** `tests/db/backup.test.ts` makes a backup, changes the data, restores, and checks that every row is back, nothing fired, and the approval log kept its history.
