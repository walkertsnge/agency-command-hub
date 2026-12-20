-- M5: ranks, goals, the plan's gates, retainers, the alerts engine and the morning digest.
--
-- 1. Packages: "Page only" and "Page + care". Neither includes edits, reports or reviews.
-- 2. Ranks: a ladder of MRR thresholds. Every move up or down is recorded when subscriptions change.
-- 3. Goals: weekly numbers per partner, daily goals, the Friday review.
-- 4. Plan gates: one function works out every gate criterion, for the page and for the alerts.
-- 5. Retainer: edit requests on the timeline, monthly reports with a share link, quarterly reviews.
-- 6. Alerts: every rule is a query in private.alert_candidates(now); private.evaluate_alerts(now)
--    opens what is new and closes what no longer holds. An alert a person resolved stays closed until
--    its cause goes away (or gets more serious).
-- 7. Schedules, and what the digest function reads.

-- ---------------------------------------------------------------------------
-- 1. Packages
-- ---------------------------------------------------------------------------
alter table public.packages add column includes_retainer boolean not null default true;
comment on column public.packages.includes_retainer is 'Edits within 48 hours, the monthly report and the quarterly review';

insert into public.packages (key, name, build_cents, monthly_cents, min_term_months, sort, includes_retainer, notes) values
  ('page_care', 'Page + care', 179000, 3900, 0, 5, false, 'Only after a no to Core. Care is hosting, security and keeping the site online: no edits, no reports'),
  ('page_only', 'Page only',   179000, 0,    0, 6, false, 'Only after a no to Core. No monthly fee, so it does not move the rank')
on conflict (key) do nothing;

-- When a client last entered a stage; the stage date on the card if the timeline has no row for it.
create function private.stage_entered_at(p_client uuid, p_stage public.pipeline_stage)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select max(a.at) from public.activity a where a.client_id = p_client and a.kind = 'stage_change' and a.payload ->> 'to' = p_stage::text),
    (select c.stage_changed_at from public.clients c where c.id = p_client)
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Ranks
-- ---------------------------------------------------------------------------
create table public.ranks (
  position int primary key check (position >= 1),
  tier int not null check (tier between 0 and 9),
  name text not null,
  level int check (level between 1 and 3),          -- null for the last rank, which has no levels
  mrr_cents bigint not null unique check (mrr_cents > 0)
);
alter table public.ranks enable row level security;
create policy "members read" on public.ranks for select to authenticated using (private.is_member());
create policy "owner writes" on public.ranks for all to authenticated using (private.is_owner()) with check (private.is_owner());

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
select 28, 9, 'The Chosen Ones', null, 2500000;

create table public.rank_history (
  id uuid primary key default gen_random_uuid(),
  position int not null check (position >= 0),      -- 0 = below the first rank
  previous int not null,
  mrr_cents bigint not null,
  at timestamptz not null default now()
);
create index rank_history_at_idx on public.rank_history (at desc);
alter table public.rank_history enable row level security;
create policy "members read" on public.rank_history for select to authenticated using (private.is_member());
-- No write policies: only the trigger below writes it.

create function private.current_mrr()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(s.monthly_cents), 0)::bigint from public.subscriptions s where s.status in ('active', 'trialing', 'past_due');
$$;

create function private.track_rank()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  mrr bigint;
  now_at int;
  was_at int;
  r public.ranks;
begin
  perform pg_advisory_xact_lock(hashtext('rank_history'));
  mrr := private.current_mrr();
  select coalesce(max(x.position), 0) into now_at from public.ranks x where x.mrr_cents <= mrr;
  select h.position into was_at from public.rank_history h order by h.at desc, h.id limit 1;
  was_at := coalesce(was_at, 0);
  if now_at <> was_at then
    insert into public.rank_history (position, previous, mrr_cents, at) values (now_at, was_at, mrr, clock_timestamp());
    select * into r from public.ranks x where x.position = now_at;
    insert into public.activity (kind, payload)
    values (case when now_at > was_at then 'rank_up' else 'rank_down' end, jsonb_build_object('name', r.name, 'level', r.level, 'mrr_cents', mrr));
  end if;
  return null;
end;
$$;

create trigger subscriptions_rank after insert or update or delete on public.subscriptions
  for each statement execute function private.track_rank();

-- Start from the subscriptions that are already there (a statement trigger fires without rows).
update public.subscriptions set status = status where false;

-- ---------------------------------------------------------------------------
-- 3. Goals
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column goals_seeded_on date,
  add column digest_enabled boolean not null default true,
  add column digest_sent_on date;

create policy "own daily goals can be removed" on public.goals_daily
  for delete to authenticated using (private.is_member() and user_id = (select auth.uid()));

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  week_start date not null check (extract(isodow from week_start) = 1),
  user_id uuid not null references public.profiles (id) on delete cascade,
  worked text not null default '',
  change text not null default '',
  updated_at timestamptz not null default now(),
  unique (week_start, user_id)
);
alter table public.weekly_reviews enable row level security;
create policy "members read" on public.weekly_reviews for select to authenticated using (private.is_member());
create policy "own review insert" on public.weekly_reviews for insert to authenticated with check (private.is_member() and user_id = (select auth.uid()));
create policy "own review update" on public.weekly_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (private.is_member() and user_id = (select auth.uid()));
create trigger weekly_reviews_updated_at before update on public.weekly_reviews for each row execute function private.touch_updated_at();

create function private.madrid_date(p_now timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$ select (p_now at time zone 'Europe/Madrid')::date; $$;

-- Gives every partner a row per metric for the week. The plan's weekly targets are for the team:
-- whatever is not yet assigned is shared out between the partners who have no row.
create function private.ensure_week(p_week date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m text;
  who uuid;
  open_target int;
  missing int;
  share int;
  weekly jsonb := coalesce((select p.targets -> 'weekly' from public.plan p), '{}');
begin
  foreach m in array array['doors', 'demo_sites', 'conversations', 'sitdowns', 'deals_closed'] loop
    select count(*) into missing from public.profiles p
    where not exists (select 1 from public.goals_weekly g where g.week_start = p_week and g.metric = m and g.user_id = p.id);
    continue when missing = 0;
    select greatest(0, coalesce((weekly ->> m)::int, 0) - coalesce(sum(g.target), 0)) into open_target
    from public.goals_weekly g where g.week_start = p_week and g.metric = m;
    for who in
      select p.id from public.profiles p
      where not exists (select 1 from public.goals_weekly g where g.week_start = p_week and g.metric = m and g.user_id = p.id)
      order by p.created_at, p.id
    loop
      share := ceil(open_target::numeric / missing);
      insert into public.goals_weekly (week_start, metric, user_id, target) values (p_week, m, who, share)
      on conflict (week_start, metric, user_id) do nothing;
      open_target := open_target - share;
      missing := missing - 1;
    end loop;
  end loop;
end;
$$;

-- Once a day per partner, so goals someone removes do not come back.
create function private.seed_daily_goals(p_today date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.goals_daily (date, user_id, text, sort)
  select p_today, p.id, left(d.value, 200), d.ordinality::int
  from public.profiles p
  cross join public.plan
  cross join lateral jsonb_array_elements_text(coalesce(plan.targets -> 'daily_defaults', '[]')) with ordinality d
  where p.goals_seeded_on is distinct from p_today;
  update public.profiles set goals_seeded_on = p_today where goals_seeded_on is distinct from p_today;
end;
$$;

-- The +1 buttons. Adds to the caller's own number for the current week and returns the new total.
create function public.goal_add(p_metric text, p_delta int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  week date := date_trunc('week', private.madrid_date(now()))::date;
  total int;
begin
  if not private.is_member() then
    raise exception 'Members only' using errcode = '42501';
  end if;
  if p_delta not between -100 and 100 then
    raise exception 'Too big a step' using errcode = '22023';
  end if;
  perform private.ensure_week(week);
  update public.goals_weekly set actual = greatest(0, actual + p_delta)
  where week_start = week and metric = p_metric and user_id = (select auth.uid())
  returning actual into total;
  return total;
end;
$$;

-- Opens the current week and today's goals when someone arrives before the scheduler has.
create function public.goals_open()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member() then
    raise exception 'Members only' using errcode = '42501';
  end if;
  perform private.ensure_week(date_trunc('week', private.madrid_date(now()))::date);
  perform private.seed_daily_goals(private.madrid_date(now()));
end;
$$;

-- New team targets and daily goals from Settings. The running week is shared out again at once; daily goals
-- change from tomorrow.
create function public.goals_set_targets(p_weekly jsonb, p_daily jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  week date := date_trunc('week', private.madrid_date(now()))::date;
  m text;
  who uuid;
  open_target int;
  missing int;
  share int;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change the targets' using errcode = '42501';
  end if;
  update public.plan set targets = targets || jsonb_build_object('weekly', coalesce(targets -> 'weekly', '{}') || p_weekly, 'daily_defaults', p_daily);
  foreach m in array array['doors', 'demo_sites', 'conversations', 'sitdowns', 'deals_closed'] loop
    continue when not p_weekly ? m;
    open_target := (p_weekly ->> m)::int;
    select count(*) into missing from public.profiles;
    for who in select p.id from public.profiles p order by p.created_at, p.id loop
      share := ceil(open_target::numeric / missing);
      insert into public.goals_weekly (week_start, metric, user_id, target) values (week, m, who, share)
      on conflict (week_start, metric, user_id) do update set target = excluded.target;
      open_target := open_target - share;
      missing := missing - 1;
    end loop;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Plan gates
-- ---------------------------------------------------------------------------
-- Criteria nobody can count from rows (agreement signed, testimonials filmed) are entered by hand.
create table public.plan_gate_values (
  gate_key text primary key check (length(gate_key) between 1 and 80),
  value int not null check (value >= 0),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.plan_gate_values enable row level security;
create policy "members read" on public.plan_gate_values for select to authenticated using (private.is_member());
create policy "members insert" on public.plan_gate_values for insert to authenticated with check (private.is_member());
create policy "members update" on public.plan_gate_values for update to authenticated using (private.is_member()) with check (private.is_member());

create function private.gate_value(p_metric text, p_key text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case p_metric
    when 'active_clients' then (select count(*) from public.clients c where c.stage in ('won', 'building', 'live'))
    when 'clients_paying' then (
      select case when count(*) = 0 then null else count(distinct s.client_id) filter (where s.status in ('active', 'trialing', 'past_due')) end
      from public.subscriptions s)
    when 'collected_cents' then (select sum(p.amount_cents)::bigint from public.payments p)
    when 'mrr_cents' then (select case when count(*) = 0 then null else private.current_mrr() end from public.subscriptions)
    when 'demo_sites_live' then (
      select count(*) from public.sites x
      where x.kind = 'demo' and x.status = 'active' and coalesce(x.prod_url, x.preview_url, x.domain) is not null)
    else (select v.value from public.plan_gate_values v where v.gate_key = p_key)
  end;
$$;

create function private.plan_gates()
returns table (phase int, phase_name text, start_day int, end_day int, gate_key text, label text, metric text, target bigint, value bigint, met boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select ph.ordinality::int - 1, ph.value ->> 'name', (ph.value ->> 'start_day')::int, (ph.value ->> 'end_day')::int,
         g.value ->> 'key', g.value ->> 'label', g.value ->> 'metric', (g.value ->> 'target')::bigint,
         v.value, coalesce(v.value >= (g.value ->> 'target')::bigint, false)
  from public.plan p
  cross join lateral jsonb_array_elements(p.phases) with ordinality ph
  cross join lateral jsonb_array_elements(ph.value -> 'gate') g
  cross join lateral (select private.gate_value(g.value ->> 'metric', g.value ->> 'key') as value) v;
$$;

create function public.plan_gates()
returns table (phase int, gate_key text, value bigint, met boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.phase, g.gate_key, g.value, g.met from private.plan_gates() g where private.is_member();
$$;

-- ---------------------------------------------------------------------------
-- 5. Retainer
-- ---------------------------------------------------------------------------
alter table public.app_settings
  add column report_day int not null default 3 check (report_day between 1 and 28);

create trigger edit_requests_activity after insert on public.edit_requests
  for each row execute function private.log_activity('edit_request', 'id', 'request', 'channel');

create function private.log_edit_done()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity (client_id, kind, payload, actor)
  values (new.client_id, 'edit_request_done',
    jsonb_build_object('id', new.id, 'request', new.request, 'on_time', new.done_at <= new.due_at), (select auth.uid()));
  return null;
end;
$$;
create trigger edit_requests_done_activity after update of done_at on public.edit_requests
  for each row when (old.done_at is null and new.done_at is not null) execute function private.log_edit_done();

-- Clients with the full service: live, on a package with edits, reports and reviews.
create function private.retainer_clients()
returns setof public.clients
language sql
stable
security definer
set search_path = ''
as $$
  select c.* from public.clients c join public.packages p on p.id = c.package_id where c.stage = 'live' and p.includes_retainer;
$$;

alter table public.monthly_reports
  add column token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (length(token) >= 32),
  add column work_done text,
  add column form_enquiries int check (form_enquiries >= 0),
  add column shared_at timestamptz,                  -- the public link works from here on
  add column updated_at timestamptz not null default now(),
  add constraint reports_enquiries check (owner_reported_enquiries >= 0),
  add constraint reports_sent_shared check (sent_at is null or shared_at is not null);
create index monthly_reports_client_idx on public.monthly_reports (client_id, month desc);
create trigger monthly_reports_updated_at before update on public.monthly_reports for each row execute function private.touch_updated_at();

-- What the client received cannot change afterwards. The owner's own count arrives later, so it can.
create function private.guard_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := (select auth.uid());
begin
  if old.sent_at is not null and
    (to_jsonb(new) - 'owner_reported_enquiries' - 'updated_at') is distinct from (to_jsonb(old) - 'owner_reported_enquiries' - 'updated_at') then
    raise exception 'report_locked: this report was already sent' using errcode = 'P0001';
  end if;
  if old.sent_at is null and new.sent_at is not null and exists (select 1 from public.profiles p where p.id = who) then
    insert into public.approval_log (action_type, client_id, approved, approved_by, result, result_ref)
    values ('report_sent', new.client_id, jsonb_build_object('month', new.month, 'suggestion', new.suggestion), who, 'sent', 'monthly_reports:' || new.id);
  end if;
  return new;
end;
$$;
create trigger monthly_reports_guard before update on public.monthly_reports
  for each row execute function private.guard_report();

create function public.report_get(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('business_name', c.business_name, 'month', r.month, 'data', r.data, 'work_done', r.work_done,
                            'suggestion', r.suggestion, 'form_enquiries', r.form_enquiries)
  from public.monthly_reports r join public.clients c on c.id = r.client_id
  where r.token = p_token and r.shared_at is not null;
$$;
revoke all on function public.report_get(text) from public;
grant execute on function public.report_get(text) to anon, authenticated;

create table public.quarterly_reviews (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  due_on date not null,
  tier_checked boolean not null default false,
  referrals_asked boolean not null default false,
  domain_checked boolean not null default false,
  notes text,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  constraint review_complete check (done_at is null or (tier_checked and referrals_asked and domain_checked))
);
create unique index quarterly_reviews_one_open on public.quarterly_reviews (client_id) where done_at is null;
alter table public.quarterly_reviews enable row level security;
create policy "members read" on public.quarterly_reviews for select to authenticated using (private.is_member());
create policy "members insert" on public.quarterly_reviews for insert to authenticated with check (private.is_member());
create policy "members update" on public.quarterly_reviews for update to authenticated using (private.is_member()) with check (private.is_member());
create policy "owner deletes" on public.quarterly_reviews for delete to authenticated using (private.is_owner());

-- Last month's report and the next quarterly review, for every full-service client.
create function private.open_retainer_work(p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  this_month date := date_trunc('month', private.madrid_date(p_now))::date;
  last_month date := (date_trunc('month', private.madrid_date(p_now)) - interval '1 month')::date;
begin
  insert into public.monthly_reports (client_id, month, due_on, work_done, data)
  select c.id, last_month, this_month + (select s.report_day - 1 from public.app_settings s),
    (select string_agg('- ' || e.request, E'\n' order by e.done_at) from public.edit_requests e
     where e.client_id = c.id and private.madrid_date(e.done_at) >= last_month and private.madrid_date(e.done_at) < this_month),
    jsonb_strip_nulls(jsonb_build_object('uptime_pct',
      (select min(x.uptime_pct_30d) from public.sites x where x.client_id = c.id and x.kind = 'production' and x.status = 'active')))
  from private.retainer_clients() c
  where private.madrid_date(private.stage_entered_at(c.id, 'live')) < this_month
  on conflict (client_id, month) do nothing;

  insert into public.quarterly_reviews (client_id, due_on)
  select c.id, (coalesce(
      (select max(private.madrid_date(q.done_at)) from public.quarterly_reviews q where q.client_id = c.id),
      private.madrid_date(private.stage_entered_at(c.id, 'live'))) + interval '3 months')::date
  from private.retainer_clients() c
  where not exists (select 1 from public.quarterly_reviews q where q.client_id = c.id and q.done_at is null)
  on conflict do nothing;
end;
$$;

-- Checklist items that need proof (the client's written sign-off, legal pages) are decisions: they go in the
-- approval log when a person ticks them. The other items stay out, or the log would be all ticks.
create function private.log_checklist_signoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := (select auth.uid());
begin
  if exists (select 1 from public.profiles p where p.id = who) then
    insert into public.approval_log (action_type, client_id, approved, approved_by, result, result_ref)
    select 'checklist_signoff', s.client_id, jsonb_strip_nulls(jsonb_build_object('item', new.label, 'evidence', coalesce(d.title, new.evidence_url))), who, 'done', 'checklist_items:' || new.id
    from public.sites s left join public.documents d on d.id = new.evidence_document_id
    where s.id = new.site_id;
  end if;
  return null;
end;
$$;
create trigger checklist_items_signoff after update of done on public.checklist_items
  for each row when (new.done and not old.done and new.requires_evidence) execute function private.log_checklist_signoff();

-- ---------------------------------------------------------------------------
-- 6. Alerts engine
-- ---------------------------------------------------------------------------
-- Set when the cause of an alert a person resolved has gone away: only then can it open again.
alter table public.alerts add column cleared_at timestamptz;
create index alerts_key_idx on public.alerts (dedupe_key, created_at desc);

create or replace function private.raise_alert(p_rule text, p_severity public.alert_severity, p_client uuid, p_entity text, p_message text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.alerts (rule, severity, client_id, entity_ref, dedupe_key, message, link)
  select p_rule, p_severity, p_client, p_entity, p_rule || ':' || p_entity, p_message, p_link
  where not exists (
    select 1 from public.alerts a
    where a.dedupe_key = p_rule || ':' || p_entity and a.resolved_by is not null and a.cleared_at is null and a.severity >= p_severity
  )
  on conflict (dedupe_key) where resolved_at is null
  do update set
    -- More serious than when it was snoozed: show it again.
    snoozed_until = case when excluded.severity > alerts.severity then null else alerts.snoozed_until end,
    severity = excluded.severity, message = excluded.message, link = excluded.link
    where (alerts.severity, alerts.message, alerts.link) is distinct from (excluded.severity, excluded.message, excluded.link);
$$;

create or replace function private.resolve_alert(p_rule text, p_entity text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.alerts set resolved_at = coalesce(resolved_at, now()), cleared_at = now()
  where dedupe_key = p_rule || ':' || p_entity and cleared_at is null;
$$;
update public.alerts set cleared_at = resolved_at where resolved_at is not null;

create function private.short_date(p_day date)
returns text
language sql
immutable
set search_path = ''
as $$ select to_char(p_day, 'FMDD Mon'); $$;

create function private.alert_candidates(p_now timestamptz)
returns table (rule text, severity public.alert_severity, client_id uuid, entity text, message text, link text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := private.madrid_date(p_now);
  local_time timestamp := p_now at time zone 'Europe/Madrid';
  week date := date_trunc('week', private.madrid_date(p_now))::date;
  this_year int := extract(year from private.madrid_date(p_now))::int;
  start_on date := (select p.start_date from public.plan p);
begin
  -- Follow-up due or overdue. Due dates are stored as a UTC day.
  return query
  select 'follow_up_due', (case when d.due < today then 'warn' else 'info' end)::public.alert_severity, c.id, 'client:' || c.id,
    c.business_name || ': ' || coalesce(nullif(c.next_action, ''), 'follow up')
      || case when d.due < today then ' (overdue since ' || private.short_date(d.due) || ')' else ' (due today)' end,
    '/clients/' || c.slug
  from public.clients c cross join lateral (select (c.next_action_due at time zone 'UTC')::date as due) d
  where c.next_action_due is not null and d.due <= today and c.stage not in ('parked', 'lost');

  -- Three touches or ten days without an answer: suggest parking.
  return query
  select 'suggest_parking', 'warn'::public.alert_severity, c.id, 'client:' || c.id,
    c.business_name || ': ' || case when t.n >= 3 then t.n || ' touches' else floor(extract(epoch from p_now - c.stage_changed_at) / 86400)::int || ' days' end
      || ' without a sit-down. Park it and pick a revisit date?',
    '/clients/' || c.slug
  from public.clients c
  cross join lateral (select count(*) as n from public.touches x where x.client_id = c.id and x.at >= c.stage_changed_at) t
  where c.stage = 'contacted' and (t.n >= 3 or c.stage_changed_at <= p_now - interval '10 days');

  return query
  select 'parked_revisit', 'info'::public.alert_severity, c.id, 'client:' || c.id,
    c.business_name || ': parked until ' || private.short_date(c.parked_until) || '. Time to get back in touch', '/clients/' || c.slug
  from public.clients c where c.stage = 'parked' and c.parked_until <= today;

  -- Edit requests: warn at 36 hours, critical past the 48-hour promise.
  return query
  select 'edit_request', (case when e.due_at < p_now then 'critical' else 'warn' end)::public.alert_severity, c.id, 'edit_request:' || e.id,
    c.business_name || ': "' || left(e.request, 80) || '" ' || case when e.due_at < p_now
      then 'is ' || greatest(1, floor(extract(epoch from p_now - e.due_at) / 3600))::int || ' h past the 48-hour promise'
      else 'has ' || greatest(1, floor(extract(epoch from e.due_at - p_now) / 3600))::int || ' h left' end,
    '/clients/' || c.slug || '/retainer'
  from public.edit_requests e join public.clients c on c.id = e.client_id
  where e.done_at is null and e.received_at <= p_now - interval '36 hours';

  return query
  select 'monthly_report', (case when today >= r.due_on + 3 then 'warn' else 'info' end)::public.alert_severity, c.id, 'report:' || r.id,
    c.business_name || ': ' || to_char(r.month, 'FMMonth') || ' report '
      || case when today >= r.due_on + 3 then 'is ' || (today - r.due_on) || ' days late' else 'is due' end,
    '/clients/' || c.slug || '/retainer'
  from public.monthly_reports r join public.clients c on c.id = r.client_id
  where r.sent_at is null and r.due_on <= today and c.stage = 'live';

  return query
  select 'quarterly_review', (case when q.due_on < today then 'warn' else 'info' end)::public.alert_severity, c.id, 'review:' || q.id,
    c.business_name || ': quarterly review ' || case when q.due_on < today then 'was due ' else 'due ' end || private.short_date(q.due_on)
      || ' (tier, two referrals, domain renewal)',
    '/clients/' || c.slug || '/retainer'
  from public.quarterly_reviews q join public.clients c on c.id = q.client_id
  where q.done_at is null and q.due_on <= today + 7 and c.stage = 'live';

  return query
  select 'deposit_unpaid', 'warn'::public.alert_severity, c.id, 'client:' || c.id,
    c.business_name || ': deposit still unpaid ' || (today - private.madrid_date(w.at)) || ' days after Won', '/clients/' || c.slug || '/money'
  from public.clients c cross join lateral (select private.stage_entered_at(c.id, 'won') as at) w
  where c.stage in ('won', 'building', 'live') and c.deposit_status <> 'paid' and w.at <= p_now - interval '7 days';

  -- Kickoff is the move to Building. Packages without a monthly fee need no direct debit.
  return query
  select 'mandate_missing', 'warn'::public.alert_severity, c.id, 'client:' || c.id,
    c.business_name || ': direct debit '
      || case c.mandate_status when 'failed' then 'failed' when 'revoked' then 'was cancelled' else 'is not set up' end
      || case c.stage when 'building' then ', and the build has started' else ', and the site is live' end,
    '/clients/' || c.slug || '/money'
  from public.clients c join public.packages p on p.id = c.package_id
  where c.stage in ('building', 'live') and p.monthly_cents > 0 and c.mandate_status not in ('active', 'pending');

  -- Weekly pace: three fifths of the week's target by Wednesday 18:00.
  if local_time >= week + interval '2 days 18 hours' and start_on <= week + 6 then
    return query
    select 'pace_behind', 'warn'::public.alert_severity, null::uuid, 'week:' || week || ':' || g.metric,
      case g.metric when 'doors' then 'Doors' when 'demo_sites' then 'Demo sites' when 'conversations' then 'Conversations' when 'sitdowns' then 'Sit-downs' else 'Deals' end
        || ' behind this week: ' || sum(g.actual) || ' of ' || sum(g.target),
      '/goals'
    from public.goals_weekly g where g.week_start = week
    group by g.metric having sum(g.actual) < floor(sum(g.target) * 0.6);
  end if;

  -- The plan is a guideline, so its gates stay at info. The phase in play is the first one whose days
  -- are not over or whose gate is not met.
  if start_on is not null then
    return query
    select 'plan_gate', 'info'::public.alert_severity, null::uuid, 'phase:' || x.phase,
      'Gate ' || (x.phase + 1) || ' (' || x.phase_name || '): ' || x.unmet || ' of ' || x.total || ' still open, '
        || case when x.left_days < 0 then 'and its date has passed. Extend the phase?'
                when x.left_days = 0 then 'due today'
                else x.left_days || ' day' || case when x.left_days = 1 then '' else 's' end || ' left' end,
      '/goals#plan'
    from (
      select g.phase, g.phase_name, g.end_day - (today - start_on + 1) as left_days, count(*) as total, count(*) filter (where not g.met) as unmet
      from private.plan_gates() g group by g.phase, g.phase_name, g.end_day
    ) x
    where x.unmet > 0 and x.left_days <= 3
    order by x.phase limit 1;
  end if;

  -- Three full selling weeks at target volume and nothing closed.
  return query
  select 'no_deals', 'warn'::public.alert_severity, null::uuid, 'week:' || week,
    'Three full weeks at target and no deal closed. Change one variable: the offer or the vertical, not both', '/goals'
  where (
      select count(*) from (
        select g.week_start from public.goals_weekly g
        where g.metric = 'doors' and g.week_start in (week - 7, week - 14, week - 21)
        group by g.week_start having sum(g.target) > 0 and sum(g.actual) >= sum(g.target)
      ) full_weeks) = 3
    and not exists (select 1 from public.goals_weekly g where g.metric = 'deals_closed' and g.actual > 0 and g.week_start in (week - 7, week - 14, week - 21))
    and not exists (select 1 from public.activity a where a.kind = 'stage_change' and a.payload ->> 'to' = 'won' and private.madrid_date(a.at) >= week - 21);

  return query
  select 'capacity', 'warn'::public.alert_severity, null::uuid, 'agency',
    count(*) || ' active clients. Delivery capacity trigger: move one partner to delivery or subcontract builds', '/pipeline'
  from public.clients c where c.stage in ('won', 'building', 'live') having count(*) >= 8;

  -- Modelo 303 and 130: 1 to 20 April, July and October, and 1 to 30 January.
  return query
  select 'tax_filing', (case when today >= f.opens then 'warn' else 'info' end)::public.alert_severity, null::uuid, 'filing:' || f.quarter,
    'Modelo 303 and 130 for ' || f.quarter || ': ' || case when today >= f.opens then 'file by ' else 'window opens ' || private.short_date(f.opens) || ', file by ' end
      || private.short_date(f.closes),
    '/revenue'
  from (
    select make_date(y, 1, 1) as opens, make_date(y, 1, 30) as closes, 'Q4 ' || (y - 1) as quarter from generate_series(this_year, this_year + 1) y
    union all
    select make_date(this_year, qn * 3 + 1, 1), make_date(this_year, qn * 3 + 1, 20), 'Q' || qn || ' ' || this_year from generate_series(1, 3) qn
  ) f
  where today between f.opens - 10 and f.closes;

  -- First week of the month; resolving it keeps it quiet until the next.
  return query
  select 'kit_digital', 'info'::public.alert_severity, null::uuid, 'month:' || to_char(today, 'YYYY-MM'),
    'Monthly check: what is the status of the Kit Digital programme?', 'https://www.acelerapyme.gob.es/kit-digital'
  where extract(day from today) <= 7;
end;
$$;

create function private.evaluate_alerts(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rules constant text[] := array['follow_up_due', 'suggest_parking', 'parked_revisit', 'edit_request', 'monthly_report', 'quarterly_review', 'deposit_unpaid',
    'mandate_missing', 'pace_behind', 'plan_gate', 'no_deals', 'capacity', 'tax_filing', 'kit_digital'];
  wanted text[] := '{}';
  c record;
begin
  perform pg_advisory_xact_lock(hashtext('evaluate_alerts'));
  for c in select * from private.alert_candidates(p_now) loop
    perform private.raise_alert(c.rule, c.severity, c.client_id, c.entity, c.message, c.link);
    wanted := wanted || (c.rule || ':' || c.entity);
  end loop;
  update public.alerts a set resolved_at = coalesce(a.resolved_at, now()), cleared_at = now()
  where a.rule = any (rules) and a.cleared_at is null and not (a.dedupe_key = any (wanted));
end;
$$;

-- On relevant writes. An alert that cannot be worked out must never block the work itself.
create function private.alerts_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform private.evaluate_alerts(now());
  exception when others then
    raise warning 'evaluate_alerts: %', sqlerrm;
  end;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['clients', 'touches', 'edit_requests', 'monthly_reports', 'quarterly_reviews', 'plan', 'plan_gate_values'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each statement execute function private.alerts_after_write()', t || '_evaluate', t);
  end loop;
end
$$;

create function public.alert_resolve(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member() then
    raise exception 'Members only' using errcode = '42501';
  end if;
  update public.alerts set resolved_at = now(), resolved_by = (select auth.uid()) where id = p_id and resolved_at is null;
  return found;
end;
$$;

create function public.alert_snooze(p_id uuid, p_until timestamptz)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member() then
    raise exception 'Members only' using errcode = '42501';
  end if;
  if p_until <= now() or p_until > now() + interval '31 days' then
    raise exception 'Snooze for up to a month' using errcode = '22023';
  end if;
  update public.alerts set snoozed_until = p_until where id = p_id and resolved_at is null;
  return found;
end;
$$;
-- The engine and the two functions above are the only writers.
drop policy "members insert" on public.alerts;
drop policy "members update" on public.alerts;

-- ---------------------------------------------------------------------------
-- 7. Digest and schedules
-- ---------------------------------------------------------------------------
-- Who gets the digest now. Claiming marks them done for the day, so a retry or an overlapping run never
-- sends twice; the function hands the claim back when sending fails.
create function public.digest_claim()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := private.madrid_date(now());
  people jsonb;
begin
  if not (select s.digest_enabled from public.app_settings s) then
    return '[]';
  end if;
  with claimed as (
    update public.profiles p set digest_sent_on = today
    where p.digest_enabled and p.digest_sent_on is distinct from today
    returning p.id, p.email, p.full_name
  )
  select jsonb_agg(jsonb_build_object('id', c.id, 'email', c.email, 'name', c.full_name)) into people from claimed c;
  return coalesce(people, '[]');
end;
$$;

create function public.digest_release(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$ update public.profiles set digest_sent_on = null where id = p_user; $$;

create function public.digest_content()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'date', private.madrid_date(now()),
    'mrr_cents', case when exists (select 1 from public.subscriptions) then private.current_mrr() end,
    'rank', (select jsonb_build_object('name', r.name, 'level', r.level) from public.ranks r where r.mrr_cents <= private.current_mrr() order by r.position desc limit 1),
    'next_rank', (select jsonb_build_object('name', r.name, 'level', r.level, 'mrr_cents', r.mrr_cents) from public.ranks r where r.mrr_cents > private.current_mrr() order by r.position limit 1),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('severity', a.severity, 'message', a.message, 'link', a.link) order by a.severity desc, a.created_at)
      from public.alerts a where a.resolved_at is null and (a.snoozed_until is null or a.snoozed_until <= now())), '[]'),
    'next_steps', coalesce((select jsonb_agg(to_jsonb(s)) from (
        select c.business_name as client, c.next_action as action, (c.next_action_due at time zone 'UTC')::date as due, p.full_name as holder, '/clients/' || c.slug as link
        from public.clients c left join public.profiles p on p.id = c.relationship_holder
        where c.next_action is not null and c.stage not in ('parked', 'lost') order by c.next_action_due nulls last, c.business_name limit 7) s), '[]')
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array['digest_claim()', 'digest_release(uuid)', 'digest_content()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['goal_add(text, int)', 'goals_open()', 'goals_set_targets(jsonb, jsonb)', 'plan_gates()', 'alert_resolve(uuid)', 'alert_snooze(uuid, timestamptz)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['ensure_week(date)', 'seed_daily_goals(date)', 'open_retainer_work(timestamptz)', 'evaluate_alerts(timestamptz)', 'alert_candidates(timestamptz)',
    'plan_gates()', 'gate_value(text, text)', 'current_mrr()', 'retainer_clients()', 'stage_entered_at(uuid, public.pipeline_stage)'] loop
    execute format('revoke all on function private.%s from public, anon, authenticated', f);
  end loop;
end
$$;

create function private.hub_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.ensure_week(date_trunc('week', private.madrid_date(now()))::date);
  perform private.seed_daily_goals(private.madrid_date(now()));
  perform private.open_retainer_work(now());
  perform private.evaluate_alerts(now());
end;
$$;
revoke all on function private.hub_tick() from public;

select cron.schedule('alerts', '*/10 * * * *', $$select private.hub_tick()$$);
-- Traffic for last month's reports, after the daily monitor. Does nothing once they are all filled.
select cron.schedule('monthly-reports', '45 4 * * *', $$select private.invoke_job('monthly-reports')$$);
-- Every quarter of an hour, but only the one at the digest time in Madrid (so summer time needs no change).
select cron.schedule('digest', '*/15 * * * *', $$
  select private.invoke_job('digest') from public.app_settings s
  where s.digest_enabled and (now() at time zone 'Europe/Madrid')::time >= s.digest_time
    and (now() at time zone 'Europe/Madrid')::time < s.digest_time + interval '15 minutes'
$$);

select private.hub_tick();
