-- Reference data the hub needs to run: packages and prices, the settings rows, the 90-day plan with its
-- suggested targets, the build checklist template and the rank ladder. No clients, payments or other
-- business records, and no sample numbers.
--
-- Safe to run any number of times: every insert skips rows that exist, so prices, targets or a plan start
-- date edited in Settings are never overwritten. Run with `npm run seed` (docs/SETUP.md). The Supabase CLI
-- also runs it after the migrations on `supabase start` and `supabase db reset`.
--
-- The migrations insert the same rows, so a database built from them is already seeded; this file
-- restores anything missing and is the one place to read what the defaults are.

-- Packages (ex-IVA). "Page + care" and "Page only" are offered only after a no to Core.
insert into public.packages (key, name, build_cents, monthly_cents, min_term_months, sort, notes) values
  ('launch',      'Launch',      79000,   9900,  0, 1, 'First 3 clients only, in exchange for a testimonial, a filmed interview and a referral introduction'),
  ('core',        'Core',        149000, 14900, 12, 2, 'Default. 5–7 pages, bilingual EN/ES, enquiry or booking form, Google Business Profile set up'),
  ('growth',      'Growth',      290000, 34900, 0,  3, 'Multi-language, reservations or e-commerce, monthly ad creative, paid traffic managed'),
  ('no_upfront',  'No-upfront',  29000,  24900, 24, 4, '24-month minimum')
on conflict (key) do nothing;

insert into public.packages (key, name, build_cents, monthly_cents, min_term_months, sort, includes_retainer, notes) values
  ('page_care', 'Page + care', 179000, 3900, 0, 5, false, 'Only after a no to Core. Care is hosting, security and keeping the site online: no edits, no reports'),
  ('page_only', 'Page only',   179000, 0,    0, 6, false, 'Only after a no to Core. No monthly fee, so it does not move the rank')
on conflict (key) do nothing;

insert into public.app_settings (id) values (true) on conflict (id) do nothing;

insert into public.integrations (kind) values
  ('stripe'), ('cloudflare'), ('uptimerobot'), ('github'), ('pagespeed'), ('google'), ('whatsapp')
on conflict (kind) do nothing;

insert into public.plan (id, start_date, phases, targets) values (
  true,
  null,
  $json$[
    {
      "key": "foundation", "name": "Foundation", "start_day": 1, "end_day": 14,
      "focus": "Choose one vertical, build 5 demo sites, register as autónomos, sign the partnership page",
      "gate": [
        {"key": "demo_sites_live", "label": "5 demo sites live", "metric": "demo_sites_live", "target": 5},
        {"key": "tarifa_plana", "label": "Tarifa plana ticked at registration", "metric": "manual", "target": 1},
        {"key": "partnership_agreement", "label": "Partnership agreement signed", "metric": "manual", "target": 1}
      ]
    },
    {
      "key": "first_three", "name": "First three clients", "start_day": 15, "end_day": 45,
      "focus": "100 doors a week, Launch price €790, film every testimonial, deliver inside 10 days",
      "gate": [
        {"key": "clients_paying", "label": "3 clients paying", "metric": "clients_paying", "target": 3},
        {"key": "testimonials_filmed", "label": "3 testimonials filmed", "metric": "testimonials_filmed", "target": 3},
        {"key": "collected", "label": "€2,400 collected", "metric": "collected_cents", "target": 240000}
      ]
    },
    {
      "key": "scale_to_ten", "name": "Scale to ten", "start_day": 46, "end_day": 90,
      "focus": "Core price €1,490, referrals from client two, one partner to delivery, raise price at client eight",
      "gate": [
        {"key": "clients", "label": "10 clients", "metric": "active_clients", "target": 10},
        {"key": "mrr", "label": "MRR at target", "metric": "mrr_cents", "target": 134000},
        {"key": "referral_closed", "label": "1 referral closed", "metric": "referrals_closed", "target": 1}
      ]
    }
  ]$json$::jsonb,
  $json${
    "weekly": {"doors": 100, "demo_sites": 5, "conversations": 25, "sitdowns": 8, "deals_closed": 1, "deals_closed_stretch": 2},
    "daily_defaults": ["20 doors between us", "WhatsApp every door within 2 hours", "Mornings sales, afternoons build"],
    "mrr_day90_cents": 134000,
    "mrr_day90_stretch_cents": 149000,
    "checkpoints": [
      {"day": 14, "suggested": true, "clients_signed": 0, "collected_cents": 0, "mrr_cents": 0,
       "activity": "5 demo sites live, agreement signed, registered"},
      {"day": 30, "suggested": true, "clients_signed": 2, "clients_note": "Launch", "collected_cents": 79000, "mrr_cents": 19800,
       "activity": "~200 doors, ~15 demo sites, ~16 sit-downs"},
      {"day": 45, "suggested": true, "clients_signed": 3, "clients_note": "Launch", "collected_cents": 240000, "mrr_cents": 29700,
       "activity": "3 testimonials filmed"},
      {"day": 60, "suggested": true, "clients_signed": 5, "clients_note": "3 Launch + 2 Core", "collected_cents": 480000, "mrr_cents": 59500,
       "activity": "First referral introduction requested"},
      {"day": 90, "suggested": true, "clients_signed": 10, "clients_note": "3 Launch + 7 Core",
       "collected_cents": 1200000, "collected_stretch_cents": 1500000, "mrr_cents": 134000, "mrr_stretch_cents": 149000,
       "activity": "1 referral closed"}
    ],
    "note": "The plan's €1,490 MRR figure assumes ten clients on Core at €149; with the first three on Launch at €99, the realistic day-90 MRR is €1,340 unless Launch clients move up a tier."
  }$json$::jsonb
) on conflict (id) do nothing;

insert into public.checklist_templates (version, active, items) values (1, true, $json$[
  {"stage_no": 1, "group": "build", "title": "Intake", "items": [
    {"key": "intake.interview", "label": "Interview recorded and uploaded", "requires_evidence": true},
    {"key": "intake.form", "label": "Intake form complete"},
    {"key": "intake.photos", "label": "10–15 real photos"},
    {"key": "intake.reviews", "label": "3 approved reviews"},
    {"key": "intake.fiscal", "label": "Fiscal name, NIF and address captured"}
  ]},
  {"stage_no": 2, "group": "build", "title": "Build", "items": [
    {"key": "build.brief", "label": "Claude build brief generated from the intake"},
    {"key": "build.v1", "label": "First version built"},
    {"key": "build.design_decision", "label": "One deliberate design decision recorded"}
  ]},
  {"stage_no": 3, "group": "build", "title": "Mobile pass at 390px", "items": [
    {"key": "mobile.no_scroll", "label": "No sideways scrolling"},
    {"key": "mobile.links", "label": "Phone is a tel: link and WhatsApp a wa.me link"},
    {"key": "mobile.text", "label": "Text at least 16px"},
    {"key": "mobile.buttons", "label": "Thumb-sized buttons"},
    {"key": "mobile.images", "label": "Images WebP under 200KB with alt text"}
  ]},
  {"stage_no": 4, "group": "build", "title": "Sign-off", "items": [
    {"key": "signoff.written", "label": "Client approval in writing, uploaded as evidence", "requires_evidence": true}
  ]},
  {"stage_no": 5, "group": "ship", "title": "Push to Git", "items": [
    {"key": "git.repo", "label": "Private repo created"},
    {"key": "git.url", "label": "Repo URL saved"}
  ]},
  {"stage_no": 6, "group": "ship", "title": "Deploy", "items": [
    {"key": "deploy.pages", "label": "Cloudflare Pages project connected"},
    {"key": "deploy.url", "label": "pages.dev URL saved"}
  ]},
  {"stage_no": 7, "group": "ship", "title": "Domain, email, form, analytics", "requires_signoff": true, "items": [
    {"key": "domain.mx", "label": "Existing MX records recorded before any change", "requires_evidence": true},
    {"key": "domain.ttl", "label": "TTL lowered a day before cutover"},
    {"key": "domain.owner", "label": "Domain registered in the client's name"},
    {"key": "domain.ssl", "label": "Custom domain attached and SSL active"},
    {"key": "domain.email", "label": "Email routing set up"},
    {"key": "domain.form", "label": "Contact form tested twice"},
    {"key": "domain.analytics", "label": "Web Analytics set to \"Enable globally\" (not the EU-excluded default)"}
  ]},
  {"stage_no": 8, "group": "ship", "title": "Launch checks", "items": [
    {"key": "launch.pagespeed", "label": "PageSpeed mobile score above 85"},
    {"key": "launch.meta", "label": "Unique title and meta description per page"},
    {"key": "launch.legal", "label": "Aviso legal and privacy policy in every footer"},
    {"key": "launch.favicon", "label": "Favicon and correct tab title"},
    {"key": "launch.placeholder", "label": "No placeholder text"},
    {"key": "launch.404", "label": "404 page"},
    {"key": "launch.gbp", "label": "Google Business Profile claimed and linked"},
    {"key": "launch.uptime", "label": "Uptime monitor created"},
    {"key": "launch.consent", "label": "Form consent checkbox unticked by default and linked to the privacy policy"},
    {"key": "launch.cookies", "label": "No non-essential cookies (or a compliant banner if the client insists on GA or a pixel)"}
  ]},
  {"stage_no": 9, "group": "keep", "title": "Live", "items": [
    {"key": "live.switch", "label": "Domain switched over"},
    {"key": "live.old_hosting", "label": "Old hosting left untouched for 7 days, then confirmed safe to cancel"}
  ]},
  {"stage_no": 10, "group": "keep", "title": "Edits within 48 hours", "items": [
    {"key": "edits.sla", "label": "Edit requests handled within 48 hours (Retainer tab log)", "recurring": true}
  ]},
  {"stage_no": 11, "group": "keep", "title": "Monthly report", "items": [
    {"key": "report.monthly", "label": "Monthly report: five numbers and one proactive suggestion", "recurring": true}
  ]}
]$json$::jsonb)
on conflict (version) do nothing;

-- Rank ladder: MRR thresholds, Bronze 1 to The Chosen Ones.
insert into public.ranks (position, tier, name, level, mrr_cents)
select (t.tier * 3 + l.level)::int, t.tier, t.name, l.level, (t.eur[l.level] * 100)::bigint
from (values
  (0, 'Bronze',       array[99, 198, 297]),
  (1, 'Silver',       array[445, 595, 740]),
  (2, 'Gold',         array[890, 1040, 1340]),
  (3, 'Platinum',     array[1650, 2000, 2400]),
  (4, 'Diamond',      array[2900, 3500, 4200]),
  (5, 'Champion',     array[5000, 5900, 6900]),
  (6, 'Master',       array[8000, 9250, 10500]),
  (7, 'Grand Master', array[12000, 13500, 15000]),
  (8, 'Legend',       array[17000, 19000, 21500])
) as t (tier, name, eur)
cross join generate_series(1, 3) as l (level)
union all
select 28, 9, 'The Chosen Ones', null, 2500000
on conflict (position) do nothing;
