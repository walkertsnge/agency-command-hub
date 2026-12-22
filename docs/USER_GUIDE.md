# Command Hub: user guide

For the two of us who run the agency. It explains what each part of the hub is for and how to use it day to day. Setting up and fixing things is in `docs/SETUP.md`.

## The rules the hub keeps

- **Nothing goes out by itself.** No email, message, payment request or website change reaches a client until one of us clicks to approve it. Each of those clicks is written to the approval log, which nobody can edit or delete.
- **Every number is real.** Every figure comes from our own records or from a connected service (Stripe, Cloudflare). Hover over or tap a number to see where it comes from. When there is nothing to count yet, the hub says "No data yet" and never shows an example number.
- **Owner and partner.** Both of us can work with every client. Only the owner can:
  - manage the team, package prices, the plan and integrations;
  - delete records.

## Signing in

Go to the hub's sign-in page, enter your work email and press **Send magic link**. Open the email and tap the link: you are in. No passwords.

- Only invited addresses can sign in. The owner invites people in **Settings → Team**.
- A link works once, and only for a short time. If it says it has expired, ask for a new one.
- On the phone the hub works the same, with bigger buttons where it matters: logging doors, ticking goals.

## Getting around

The rail on the left (the menu button on a phone) holds the main pages:

**Command Center**, **Pipeline**, **Clients**, **Sites**, **Revenue**, **Goals**, **Approvals** and **Settings**.

Shortcuts on a laptop:

- **Ctrl K** opens search and commands: find any client, or jump anywhere.
- **N** adds a lead.
- **G** then a letter goes to a page: **G H** Command Center, **G P** Pipeline, **G C** Clients, and so on.

**Quick add** (top of the rail, or the **+** on a phone) adds a new lead from anywhere.

## Command Center

The home screen: where the agency stands right now.

- **Your rank**, top left. It follows our MRR: the monthly income from active subscriptions. It runs from Bronze 1 up to The Chosen Ones and can go down as well as up. The bar shows how far it is to the next rank. When we reach a new rank, a full-screen moment marks it once.
- **The core**, in the middle. It shows the agency as a living system: each client is a node, coloured by stage. It slows to a still image on phones that ask for less motion.
- **Scroll down** for the panels:
  - **Alerts:** what needs attention. **Snooze** puts one off; **Resolve** closes it.
  - **Revenue:** MRR, total revenue, the tax reserve.
  - **Next steps:** today's goals and every client's next action, with **Done**.
  - **Pipeline:** how many leads are at each stage.
  - **Outreach**, **Builds**, **Client health**, the plan, and recent activity.

## Pipeline

Every lead and client, by stage:

1. Lead
2. Demo built
3. Contacted
4. Sit-down booked
5. Proposal sent
6. Won
7. Building
8. Live

Parked and Lost sit apart.

- Drag a card to move it, or use the table view.
- Moving to **Won** asks for the package, and for the deposit and direct debit status. It is logged.
- **Parked** needs a date to come back to it. **Lost** needs a reason.

## A client's workspace

Open any client for their tabs:

| Tab | What it is for |
|---|---|
| **Overview** | Contacts, the timeline of every touch, the next action. |
| **Intake** | Send the intake link (or copy it straight from the **Clients** page). The client fills it in on their phone, in English or Spanish, and the answers land here. |
| **Brand & assets** | Their logo, photos and fonts. Only files marked real and approved go on the site. |
| **Documents & evidence** | Contracts, the partnership paperwork, screenshots for the build checklist. |
| **Build** | The checklist for their site, with progress, the build brief and the template it starts from. Sign-off steps need evidence attached. |
| **Sites** | Their demo and live site: uptime, deploys, SSL, domain expiry, PageSpeed. |
| **Retainer** | Edit requests (48-hour promise), monthly reports, the quarterly review. |
| **Money** | Proposal, payments, subscription, facturas. |

**Removing a client or prospect** (owner): open them and press **Delete client**. It removes everything kept under them, including uploaded files, and cannot be undone. The approval log keeps who did it and when. A client with payments, a subscription or an accepted proposal cannot be deleted: move them to **Lost** instead.

## Proposals and payments

1. From the client's **Money** tab, create the proposal and send its private link. The client sees the prices with IVA and accepts on the page.
2. After they accept, the same page lets them pay the deposit by card and set up the monthly direct debit (SEPA). Stripe handles the payment. The hub only records the result.
3. Payments made another way (cash, bank transfer) are added by hand on **Revenue** or the client's Money tab.
4. Type each payment's **factura number** in by hand from Holded or Quipu.

**Revenue** shows MRR, total revenue (everything collected so far, ex-IVA) and the **tax reserve**: 21% IVA plus 20% IRPF set aside, minus what you have moved to the tax account. It is a guide, not tax advice.

## Sites

Three tabs.

**Library** holds every build, from the first design to the live site. Each build has a **phase**:

| Phase | Meaning |
|---|---|
| Design | Mock-ups and concepts, nothing deployed yet |
| In progress | Being built for a client |
| Demo | A demo site for a prospect |
| Live | Online for a client (builds in progress turn live when the client moves to Live) |
| Archived | Kept for reference, no longer monitored |

Filter by phase, business type or template, search by client, label or tag, and sort by when a build was last worked on. Each card links to the design file (Framer or Figma), the site, and the client's Build tab. **Add picture** uploads a screenshot so builds are easy to recognise. **Edit** changes the phase, links, template and tags.

**Templates** is the catalogue of designs you build from. Add each template once: its link, a screenshot, the business types and styles it suits, and its pages. **Retire** hides a template from suggestions; builds that used it keep it. For bought packs, check the licence allows client work first.

On a client's **Build** tab, the template panel suggests the best matches from their business type and intake answers (the look they described, the pages they want), with the reasons. **Use this template** records the choice, and the build brief names it.

**Monitoring** shows every deployed site with its health. The checks run by themselves:

| Check | How often |
|---|---|
| Uptime | Every 5 minutes |
| Deploys | Every 10 minutes |
| Domains, SSL and visits | Daily |
| PageSpeed | Weekly, or on demand from a site's tab |

A site that goes down, a failed deploy, or an SSL certificate or domain about to expire raises an alert.

## Goals

- **Weekly numbers:** doors, conversations, sit-downs, demo sites, deals. Tap **+1** as you go; each of us logs our own, and the bar is the team's.
- **Daily goals:** a short list each day, ticked off.
- **The rank and the ladder:** every rank and what it takes.
- **The 90-day plan:** phases, gates and suggested targets, kept as a guideline. Day 1 is set in **Settings → Plan and targets**.
- **The Friday review:** the week's numbers next to the targets.

## Approvals

The approval log: every consequential action, who approved it, when, and the result. Examples: a stage moved to Won or Lost, a proposal sent, a payment recorded, a checklist sign-off.

You can filter it and export it as CSV. Nothing in it can be changed or deleted, even by the owner.

## Settings

| Page | For |
|---|---|
| **Team** | Your name, the members, and (owner) inviting people, changing roles and removing access. Removing someone keeps their history; inviting the same address again brings them back. |
| **Packages and prices** (owner) | Build and monthly prices without IVA, and minimum terms. New proposals use them; clients who signed keep their prices. Untick "Offered" to retire a package. |
| **Plan and targets** (owner) | Day 1, the weekly targets, the daily goals, the suggested checkpoints. |
| **Notifications** | The 08:30 morning email: on or off. |
| **Integrations** (owner) | Whether Stripe, Cloudflare, UptimeRobot and the others are connected. |
| **Health** | Whether everything runs: scheduled jobs, errors, and how much of the free plans we use. |

## When something goes wrong

- **A page shows "This page could not load."** Press **Try again**. Nothing you typed is lost. The error is recorded automatically and appears under **Settings → Health**, with the page it happened on.
- **Settings → Health** leads with a single line: "Everything is running", or the most serious problem.
  - A **failed job** shows its error message.
  - A **late job** has not run when it should have.
  - **Database** and **Files** warn from 70% of the free plan.
  - Once a problem is solved, press **Mark fixed** on the error.
- **Clients see a plain error page** on the intake form, proposal or report if something breaks there, and it is recorded the same way.

## Backups: once a week

The free plan keeps no backups, so the owner runs one on the laptop each week:

```
npm run backup
```

Then copy the new folder in `backups/` to a private place. How to restore is in `docs/BACKUPS.md`.
