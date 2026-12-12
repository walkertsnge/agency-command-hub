-- Phase 1 business tables (spec section 7). Money is integer cents (bigint), EUR only.

create type public.pipeline_stage as enum (
  'lead', 'demo_built', 'contacted', 'sitdown_booked', 'proposal_sent',
  'won', 'building', 'live', 'parked', 'lost'
);
create type public.sales_track as enum ('A', 'B');
create type public.channel_kind as enum ('phone', 'whatsapp', 'email', 'in_person', 'other');
create type public.deposit_status as enum ('none', 'requested', 'paid');
create type public.mandate_status as enum ('missing', 'pending', 'active', 'failed', 'revoked');
create type public.asset_kind as enum ('logo', 'photo', 'font', 'other');
create type public.site_kind as enum ('demo', 'production');
create type public.payment_source as enum ('stripe', 'manual');
create type public.payment_kind as enum ('deposit', 'balance', 'retainer', 'other');
create type public.proposal_status as enum ('draft', 'sent', 'viewed', 'accepted', 'declined', 'expired');
create type public.alert_severity as enum ('info', 'warn', 'critical');
create type public.proposer as enum ('user', 'ai');

-- ---------------------------------------------------------------------------
-- Reference / settings (owner writes)
-- ---------------------------------------------------------------------------
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  build_cents bigint not null check (build_cents >= 0),
  monthly_cents bigint not null check (monthly_cents >= 0),
  min_term_months int not null default 0 check (min_term_months >= 0),
  notes text,
  sort int not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.plan (
  id boolean primary key default true check (id),          -- singleton row
  start_date date,                                          -- Day 1; null until set in Settings
  phases jsonb not null default '[]',
  targets jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  version int not null unique,
  items jsonb not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index checklist_templates_one_active on public.checklist_templates (active) where active;

create table public.app_settings (
  id boolean primary key default true check (id),           -- singleton row
  spline_scene_url text,
  hero_mode text not null default 'r3f' check (hero_mode in ('r3f', 'spline')),
  digest_enabled boolean not null default true,
  digest_time time not null default '08:30',
  updated_at timestamptz not null default now()
);

-- Integration status only. Secrets never live in this table.
create table public.integrations (
  kind text primary key check (kind in ('stripe', 'cloudflare', 'uptimerobot', 'github', 'pagespeed', 'google', 'whatsapp')),
  status text not null default 'not_connected' check (status in ('not_connected', 'ok', 'error', 'needs_reauth')),
  last_sync_at timestamptz,
  last_error text,
  config jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clients and CRM
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_name text not null,
  vertical text not null default 'other' check (vertical in (
    'renovation', 'clinic', 'villa_rental', 'legal', 'leisure', 'restaurant', 'other'
  )),
  town text,
  track public.sales_track not null default 'A',
  stage public.pipeline_stage not null default 'lead',
  stage_changed_at timestamptz not null default now(),
  relationship_holder uuid references public.profiles (id) on delete set null,
  package_id uuid references public.packages (id) on delete set null,
  phone text,
  whatsapp text,
  email extensions.citext,
  website text,
  value_per_customer_note text,
  how_we_met text,
  referral_source text,
  lost_reason text,
  parked_until date,
  next_action text,
  next_action_due timestamptz,
  deposit_status public.deposit_status not null default 'none',
  mandate_status public.mandate_status not null default 'missing',
  stripe_customer_id text unique,
  fiscal_name text,
  nif text,
  registered_address text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parked_needs_revisit check (stage <> 'parked' or parked_until is not null),
  constraint lost_needs_reason check (stage <> 'lost' or nullif(trim(lost_reason), '') is not null)
);
create index clients_stage_idx on public.clients (stage);
create index clients_holder_idx on public.clients (relationship_holder);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  role text,
  email extensions.citext,
  phone text,                -- E.164
  whatsapp text,             -- E.164
  preferred_channel public.channel_kind,
  language text not null default 'en' check (language in ('en', 'es', 'other')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index contacts_client_idx on public.contacts (client_id);
create index contacts_email_idx on public.contacts (email);
create index contacts_phone_idx on public.contacts (whatsapp);

create table public.touches (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  channel public.channel_kind not null,
  note text,
  by uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
create index touches_client_idx on public.touches (client_id, at desc);

create table public.intake_responses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  token text not null unique check (length(token) >= 32),
  data jsonb not null default '{}',
  completed_pct int not null default 0 check (completed_pct between 0 and 100),
  submitted_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index intake_client_idx on public.intake_responses (client_id);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.asset_kind not null,
  path text not null unique,            -- storage object path, bucket client-files
  tags text[] not null default '{}',
  is_real_and_approved boolean not null default false,
  meta jsonb not null default '{}',
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create index assets_client_idx on public.assets (client_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  category text not null check (category in (
    'interview_recording', 'written_approval', 'contract', 'partnership_agreement',
    'proposal', 'factura', 'domain_record', 'dns_snapshot', 'testimonial', 'screenshot', 'other'
  )),
  path text not null unique,
  title text not null,
  size_bytes bigint,
  mime_type text,
  uploaded_by uuid references public.profiles (id) on delete set null,   -- null = uploaded by the client via intake
  uploaded_at timestamptz not null default now()
);
create index documents_client_idx on public.documents (client_id);

-- ---------------------------------------------------------------------------
-- Sites and builds
-- ---------------------------------------------------------------------------
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.site_kind not null,
  provider text not null default 'cloudflare_pages',
  provider_project_id text,
  production_branch text default 'main',
  repo_url text,
  prod_url text,
  preview_url text,
  domain text,
  domain_expires_at timestamptz,
  domain_auto_renew boolean,
  ssl_expires_at timestamptz,
  ssl_status text,                      -- 'active' | 'unknown' | ...
  uptime_monitor_id text,
  uptime_status text,
  uptime_pct_30d numeric(5, 2),
  last_deploy_at timestamptz,
  last_deploy_status text,
  last_deploy_commit text,
  pagespeed_mobile int check (pagespeed_mobile between 0 and 100),
  pagespeed_at timestamptz,
  visits_30d int,
  analytics_excludes_eu boolean,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sites_client_idx on public.sites (client_id);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  template_version int not null,
  stage_no int not null check (stage_no between 1 and 11),
  key text not null,
  label text not null,
  sort int not null default 0,
  requires_evidence boolean not null default false,
  recurring boolean not null default false,
  done boolean not null default false,
  done_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  evidence_url text,
  evidence_document_id uuid references public.documents (id) on delete set null,
  assignee uuid references public.profiles (id) on delete set null,
  unique (site_id, key)
);

create table public.edit_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  request text not null,
  channel public.channel_kind not null,
  received_at timestamptz not null default now(),
  due_at timestamptz not null,           -- received_at + 48h, maintained by trigger
  done_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null
);
create index edit_requests_open_idx on public.edit_requests (due_at) where done_at is null;

create table public.monthly_reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  due_on date,
  data jsonb not null default '{}',
  suggestion text,
  owner_reported_enquiries int,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, month)
);

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------
create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  token text not null unique check (length(token) >= 32),
  package_id uuid references public.packages (id) on delete set null,
  line_items jsonb not null default '[]',
  status public.proposal_status not null default 'draft',
  sent_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  expires_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id) on delete set null,
  source public.payment_source not null,
  kind public.payment_kind not null,
  amount_cents bigint not null,                 -- ex-IVA; negative for refunds
  iva_cents bigint not null default 0,
  paid_at timestamptz not null,
  stripe_object_id text unique,
  factura_number text,
  notes text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payments_paid_at_idx on public.payments (paid_at);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id) on delete set null,
  stripe_subscription_id text unique,
  monthly_cents bigint not null check (monthly_cents >= 0),
  status text not null,
  started_at timestamptz,
  min_term_end date,
  canceled_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Webhook idempotency: a Stripe event id is stored once; replays are ignored.
create table public.stripe_events (
  id text primary key,
  type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

-- Money moved into the tax-reserve account (reduces the reserve still to set aside).
create table public.reserve_transfers (
  id uuid primary key default gen_random_uuid(),
  amount_cents bigint not null check (amount_cents > 0),
  moved_at date not null default current_date,
  note text,
  by uuid references public.profiles (id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Goals, alerts, approvals, activity
-- ---------------------------------------------------------------------------
create table public.goals_weekly (
  id uuid primary key default gen_random_uuid(),
  week_start date not null check (extract(isodow from week_start) = 1),
  metric text not null check (metric in ('doors', 'demo_sites', 'conversations', 'sitdowns', 'deals_closed')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  target int not null default 0,
  actual int not null default 0 check (actual >= 0),
  unique (week_start, metric, user_id)
);

create table public.goals_daily (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  text text not null,
  done boolean not null default false,
  sort int not null default 0
);
create index goals_daily_idx on public.goals_daily (user_id, date);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  rule text not null,
  severity public.alert_severity not null,
  client_id uuid references public.clients (id) on delete cascade,
  entity_ref text,                     -- e.g. 'site:<uuid>', 'edit_request:<uuid>'
  dedupe_key text not null,            -- one open alert per rule + entity
  message text not null,
  link text,
  created_at timestamptz not null default now(),
  snoozed_until timestamptz,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create unique index alerts_open_dedupe on public.alerts (dedupe_key) where resolved_at is null;

-- Append-only. See 20261212140738_rls.sql for the guard trigger and grants.
create table public.approval_log (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.approval_log (id),   -- follow-up result of an earlier approval
  action_type text not null,
  client_id uuid references public.clients (id) on delete set null,
  proposed jsonb,
  approved jsonb,
  diff text,
  proposed_by public.proposer not null default 'user',
  approved_by uuid not null references public.profiles (id),
  approved_at timestamptz not null default now(),
  result text,
  result_ref text
);
create index approval_log_client_idx on public.approval_log (client_id, approved_at desc);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}',
  actor uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
create index activity_client_idx on public.activity (client_id, at desc);
create index activity_at_idx on public.activity (at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger packages_updated_at before update on public.packages for each row execute function private.touch_updated_at();
create trigger plan_updated_at before update on public.plan for each row execute function private.touch_updated_at();
create trigger app_settings_updated_at before update on public.app_settings for each row execute function private.touch_updated_at();
create trigger integrations_updated_at before update on public.integrations for each row execute function private.touch_updated_at();
create trigger clients_updated_at before update on public.clients for each row execute function private.touch_updated_at();
create trigger intake_updated_at before update on public.intake_responses for each row execute function private.touch_updated_at();
create trigger sites_updated_at before update on public.sites for each row execute function private.touch_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function private.touch_updated_at();

-- 48-hour edit SLA.
create function private.set_edit_due_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.due_at = new.received_at + interval '48 hours';
  return new;
end;
$$;

create trigger edit_requests_due_at before insert or update of received_at on public.edit_requests
  for each row execute function private.set_edit_due_at();

-- Every stage move lands on the client's timeline, whoever (or whatever) made it.
create function private.track_stage_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity (client_id, kind, payload, actor)
    values (new.id, 'client_created', jsonb_build_object('stage', new.stage), (select auth.uid()));
  elsif new.stage is distinct from old.stage then
    new.stage_changed_at = now();
    insert into public.activity (client_id, kind, payload, actor)
    values (new.id, 'stage_change', jsonb_build_object('from', old.stage, 'to', new.stage), (select auth.uid()));
  end if;
  return new;
end;
$$;

create trigger clients_stage_insert after insert on public.clients
  for each row execute function private.track_stage_change();
create trigger clients_stage_update before update of stage on public.clients
  for each row execute function private.track_stage_change();
