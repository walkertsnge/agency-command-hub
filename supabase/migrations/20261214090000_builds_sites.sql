-- M3: builds and sites.
--
-- 1. Sites get the fields the monitor and the Build tab need.
-- 2. Creating a production site copies the active checklist template into checklist_items.
-- 3. Checklist rules: evidence items need an evidence file, the domain stage needs the written
--    sign-off first, and every tick is stamped with who and when.
-- 4. Site alerts: down, deploy failed, SSL and domain expiry, PageSpeed, EU-excluded analytics.
--    Evaluated whenever a site row changes, so the monitor jobs only have to write the facts.
-- 5. Monitor jobs: service-role functions the Edge Functions call, a job_runs log, and pg_cron
--    schedules that call the Edge Functions with a shared secret from Vault. The schedules do
--    nothing until the 'project_url' and 'cron_secret' Vault secrets exist.

-- ---------------------------------------------------------------------------
-- 1. Site fields
-- ---------------------------------------------------------------------------
alter table public.sites
  add column label text,
  add column zone_id text,
  add column deploys jsonb not null default '{}',          -- {production: {...}, preview: {...}}
  add column uptime_checked_at timestamptz,
  add column uptime_detail text,
  add column analytics_site_tag text,
  add column analytics_top_pages jsonb,
  add column monitor_errors jsonb not null default '{}',    -- last error per job, shown in the UI
  add column brief_md text,
  add column brief_generated_at timestamptz,
  add column design_decision text,
  add column design_notes text,
  add constraint sites_prod_url_http check (prod_url is null or prod_url ~* '^https?://'),
  add constraint sites_preview_url_http check (preview_url is null or preview_url ~* '^https?://'),
  add constraint sites_repo_url_http check (repo_url is null or repo_url ~* '^https?://');

-- ---------------------------------------------------------------------------
-- 2. Checklist from the active template
-- ---------------------------------------------------------------------------
create function private.create_site_checklist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tpl public.checklist_templates;
begin
  if new.kind <> 'production' then
    return new;
  end if;
  if exists (select 1 from public.checklist_items i where i.site_id = new.id) then
    return new;
  end if;
  select * into tpl from public.checklist_templates where active limit 1;
  if not found then
    return new;
  end if;

  insert into public.checklist_items (site_id, template_version, stage_no, key, label, sort, requires_evidence, recurring)
  select new.id,
         tpl.version,
         (g.value ->> 'stage_no')::int,
         i.value ->> 'key',
         i.value ->> 'label',
         ((g.ordinality - 1) * 100 + i.ordinality)::int,
         coalesce((i.value ->> 'requires_evidence')::boolean, false),
         coalesce((i.value ->> 'recurring')::boolean, false)
  from jsonb_array_elements(tpl.items) with ordinality g
  cross join lateral jsonb_array_elements(g.value -> 'items') with ordinality i;
  return new;
end;
$$;

create trigger sites_checklist after insert or update of kind on public.sites
  for each row execute function private.create_site_checklist();

-- ---------------------------------------------------------------------------
-- 3. Checklist rules
-- ---------------------------------------------------------------------------
-- Runs as the caller (no security definer), so current_user is "authenticated" for the app.
create function private.guard_checklist_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  site_client uuid;
begin
  if current_user = 'authenticated' and (
    new.site_id <> old.site_id or new.key <> old.key or new.stage_no <> old.stage_no
    or new.requires_evidence <> old.requires_evidence or new.recurring <> old.recurring
  ) then
    raise exception 'Checklist rules come from the template' using errcode = '42501';
  end if;

  select s.client_id into site_client from public.sites s where s.id = new.site_id;

  if new.evidence_document_id is not null and not exists (
    select 1 from public.documents d where d.id = new.evidence_document_id and d.client_id = site_client
  ) then
    raise exception 'The evidence file belongs to another client' using errcode = '22023';
  end if;

  if new.done and not old.done then
    if new.requires_evidence and new.evidence_document_id is null then
      raise exception 'evidence_required: upload the evidence file before ticking "%"', new.label using errcode = 'P0001';
    end if;
    if new.stage_no = 7 and not exists (
      select 1 from public.checklist_items i where i.site_id = new.site_id and i.key = 'signoff.written' and i.done
    ) then
      raise exception 'signoff_required: the written sign-off comes before the domain step' using errcode = 'P0001';
    end if;
    new.done_by := coalesce((select auth.uid()), new.done_by);
    new.done_at := now();
  elsif not new.done then
    new.done_by := null;
    new.done_at := null;
  end if;
  return new;
end;
$$;

create trigger checklist_items_guard before update on public.checklist_items
  for each row execute function private.guard_checklist_item();

-- Checklist rows come from the template only. current_user is the role running the statement:
-- "authenticated" for the app, the function owner inside the template trigger above.
create function private.checklist_items_from_template_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    raise exception 'Checklist items come from the template' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger checklist_items_no_direct_insert before insert on public.checklist_items
  for each row execute function private.checklist_items_from_template_only();

-- Progress per site: done / total, recurring "keep" items excluded.
create view public.site_progress
with (security_invoker = true) as
select s.id as site_id,
       s.client_id,
       count(i.id) filter (where not i.recurring)::int as total,
       count(i.id) filter (where not i.recurring and i.done)::int as done,
       case when count(i.id) filter (where not i.recurring) = 0 then null
            else round(100.0 * count(i.id) filter (where not i.recurring and i.done)
                       / count(i.id) filter (where not i.recurring))::int end as pct
from public.sites s
left join public.checklist_items i on i.site_id = s.id
group by s.id, s.client_id;

grant select on public.site_progress to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Site alerts
-- ---------------------------------------------------------------------------
create function private.raise_alert(p_rule text, p_severity public.alert_severity, p_client uuid, p_entity text, p_message text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.alerts (rule, severity, client_id, entity_ref, dedupe_key, message, link)
  values (p_rule, p_severity, p_client, p_entity, p_rule || ':' || p_entity, p_message, p_link)
  on conflict (dedupe_key) where resolved_at is null
  do update set severity = excluded.severity, message = excluded.message, link = excluded.link;
$$;

create function private.resolve_alert(p_rule text, p_entity text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.alerts set resolved_at = now()
  where dedupe_key = p_rule || ':' || p_entity and resolved_at is null;
$$;

create function private.evaluate_site_alerts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entity text := 'site:' || new.id;
  name text;
  slug text;
  link text;
  where_ text;
begin
  select c.business_name, c.slug into name, slug from public.clients c where c.id = new.client_id;
  link := '/clients/' || slug || '/sites';
  where_ := coalesce(new.domain, new.prod_url, new.label, 'a site');

  -- Site down (critical).
  if new.status = 'active' and new.uptime_status = 'down' then
    perform private.raise_alert('site_down', 'critical', new.client_id, entity,
      name || ': ' || where_ || ' is down' || coalesce(' (' || new.uptime_detail || ')', ''), link);
  else
    perform private.resolve_alert('site_down', entity);
  end if;

  -- Latest production deploy failed.
  if new.last_deploy_status = 'failure' then
    perform private.raise_alert('deploy_failed', 'warn', new.client_id, entity,
      name || ': the latest production deploy failed' || coalesce(' (' || left(new.last_deploy_commit, 80) || ')', ''), link);
  else
    perform private.resolve_alert('deploy_failed', entity);
  end if;

  -- SSL certificate expiry within 21 days (critical within 7).
  if new.ssl_expires_at is not null and new.ssl_expires_at < now() + interval '21 days' then
    perform private.raise_alert('ssl_expiry',
      case when new.ssl_expires_at < now() + interval '7 days' then 'critical' else 'warn' end::public.alert_severity,
      new.client_id, entity,
      name || ': SSL certificate for ' || where_ || ' expires ' || to_char(new.ssl_expires_at, 'DD Mon YYYY'), link);
  else
    perform private.resolve_alert('ssl_expiry', entity);
  end if;

  -- Domain registration expiry within 30 days (critical within 7, or when auto-renew is off).
  if new.domain_expires_at is not null and new.domain_expires_at < now() + interval '30 days' then
    perform private.raise_alert('domain_expiry',
      case when new.domain_expires_at < now() + interval '7 days' or new.domain_auto_renew is false then 'critical' else 'warn' end::public.alert_severity,
      new.client_id, entity,
      name || ': domain ' || coalesce(new.domain, '') || ' expires ' || to_char(new.domain_expires_at, 'DD Mon YYYY')
        || case when new.domain_auto_renew is false then ' and auto-renew is off' else '' end, link);
  else
    perform private.resolve_alert('domain_expiry', entity);
  end if;

  -- PageSpeed mobile below 85 (production only).
  if new.kind = 'production' and new.pagespeed_mobile is not null and new.pagespeed_mobile < 85 then
    perform private.raise_alert('pagespeed_low', 'warn', new.client_id, entity,
      name || ': PageSpeed mobile score is ' || new.pagespeed_mobile || ' (target 85+)', link);
  else
    perform private.resolve_alert('pagespeed_low', entity);
  end if;

  -- Web Analytics still excluding EU visitors.
  if new.analytics_excludes_eu is true then
    perform private.raise_alert('analytics_excludes_eu', 'warn', new.client_id, entity,
      name || ': Web Analytics excludes EU visitors. Set it to "Enable globally".', link);
  else
    perform private.resolve_alert('analytics_excludes_eu', entity);
  end if;

  return new;
end;
$$;

create trigger sites_alerts after insert or update on public.sites
  for each row execute function private.evaluate_site_alerts();

-- A removed site leaves no open alerts behind.
create function private.resolve_site_alerts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.alerts set resolved_at = now()
  where entity_ref = 'site:' || old.id and resolved_at is null;
  return old;
end;
$$;

create trigger sites_alerts_cleanup after delete on public.sites
  for each row execute function private.resolve_site_alerts();

-- ---------------------------------------------------------------------------
-- 5. Monitor jobs
-- ---------------------------------------------------------------------------
create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  detail jsonb not null default '{}'
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

alter table public.job_runs enable row level security;
create policy "members read" on public.job_runs for select to authenticated using (private.is_member());

-- The Edge Functions write through these, with the service role only.
create function public.monitor_record_uptime(p_site uuid, p_up boolean, p_detail text, p_uptime_pct numeric default null)
returns void
language sql
set search_path = ''
as $$
  update public.sites
  set uptime_status = case when p_up then 'up' else 'down' end,
      uptime_detail = case when p_up then null else left(p_detail, 200) end,
      uptime_checked_at = now(),
      uptime_pct_30d = coalesce(p_uptime_pct, uptime_pct_30d)
  where id = p_site;
$$;

create function public.monitor_record_deploys(p_site uuid, p_production jsonb, p_preview jsonb)
returns void
language sql
set search_path = ''
as $$
  update public.sites
  set deploys = jsonb_strip_nulls(jsonb_build_object('production', p_production, 'preview', p_preview)),
      last_deploy_at = coalesce((p_production ->> 'created_on')::timestamptz, last_deploy_at),
      last_deploy_status = coalesce(p_production ->> 'status', last_deploy_status),
      last_deploy_commit = coalesce(p_production ->> 'commit_message', last_deploy_commit),
      prod_url = coalesce(prod_url, p_production ->> 'url'),
      preview_url = coalesce(p_preview ->> 'url', preview_url)
  where id = p_site;
$$;

create function public.monitor_job_error(p_site uuid, p_job text, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.sites
  set monitor_errors = case when p_error is null then monitor_errors - p_job
                            else monitor_errors || jsonb_build_object(p_job, jsonb_build_object('error', left(p_error, 300), 'at', now())) end
  where id = p_site;
$$;

revoke all on function public.monitor_record_uptime(uuid, boolean, text, numeric) from public, anon, authenticated;
revoke all on function public.monitor_record_deploys(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.monitor_job_error(uuid, text, text) from public, anon, authenticated;
grant execute on function public.monitor_record_uptime(uuid, boolean, text, numeric) to service_role;
grant execute on function public.monitor_record_deploys(uuid, jsonb, jsonb) to service_role;
grant execute on function public.monitor_job_error(uuid, text, text) to service_role;

-- Scheduling. pg_net posts to the Edge Function with the shared CRON_SECRET (not the service
-- key, which pg_net would leave readable in net.http_request_queue).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create function private.invoke_job(p_function text, p_body jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
  if base is null or secret is null then
    return; -- not configured yet (local stack, or before setup): do nothing
  end if;
  perform net.http_post(
    url := base || '/functions/v1/' || p_function,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := p_body,
    timeout_milliseconds := 150000
  );
end;
$$;

revoke all on function private.invoke_job(text, jsonb) from public;

select cron.schedule('monitor-uptime',    '*/5 * * * *', $$select private.invoke_job('monitor-uptime')$$);
select cron.schedule('monitor-deploys',   '*/10 * * * *', $$select private.invoke_job('monitor-deploys')$$);
select cron.schedule('monitor-daily',     '15 4 * * *',  $$select private.invoke_job('monitor-daily')$$);
select cron.schedule('monitor-pagespeed', '30 4 * * 1',  $$select private.invoke_job('monitor-pagespeed')$$);
select cron.schedule('job-runs-cleanup',  '0 3 * * *',   $$delete from public.job_runs where started_at < now() - interval '30 days'$$);
