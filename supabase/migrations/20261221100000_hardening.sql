-- M6 hardening: team management with safety rules, the error log, and the health summary.

-- ---------------------------------------------------------------------------
-- 1. Team: removing someone keeps their history (touches, goals and the approval log point at
--    their profile), so a removed member keeps a profile row with removed_at set and loses access.
-- ---------------------------------------------------------------------------
alter table public.profiles add column removed_at timestamptz;
comment on column public.profiles.removed_at is 'Set when the owner removes this person. A removed profile is not a member.';

create or replace function private.app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.removed_at is null;
$$;

create or replace function private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.removed_at is null);
$$;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner' and p.removed_at is null
  );
$$;

-- Removed members may still read their own row, so the app can tell them they no longer have access.
create policy "self reads own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Role and access changes: owner only, never leaving the hub without an active owner.
create or replace function private.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  privileged boolean := private.is_owner() or (select auth.role()) = 'service_role';
begin
  if tg_op = 'UPDATE' then
    if (new.role is distinct from old.role or new.removed_at is distinct from old.removed_at) and not privileged then
      raise exception 'Only the owner can change roles or access' using errcode = '42501';
    end if;
    if new.removed_at is not null and old.removed_at is null and new.id = (select auth.uid()) then
      raise exception 'You cannot remove yourself' using errcode = '42501';
    end if;
  end if;

  if old.role = 'owner' and old.removed_at is null
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.removed_at is not null)
     and not exists (
       select 1 from public.profiles p
       where p.role = 'owner' and p.removed_at is null and p.id <> old.id
     ) then
    raise exception 'The hub needs at least one owner' using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update or delete on public.profiles
  for each row execute function private.guard_profile_role();

-- Invite someone (or bring a removed member back). Owner only.
create function public.invite_member(p_email text, p_role public.user_role)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr extensions.citext := lower(trim(p_email));
  existing public.profiles;
  auth_id uuid;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can invite people' using errcode = '42501';
  end if;
  if addr is null or addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That does not look like an email address' using errcode = '22023';
  end if;

  insert into public.allowed_emails (email, role) values (addr, p_role)
  on conflict (email) do update set role = excluded.role;

  select * into existing from public.profiles where email = addr;
  if found then
    update public.profiles set removed_at = null, role = p_role where id = existing.id;
    return 'restored';
  end if;

  -- Someone who signed in before but has no profile (removed long ago, or invited after a failed sign-up).
  select u.id into auth_id from auth.users u where lower(u.email) = addr::text;
  if auth_id is not null then
    insert into public.profiles (id, email, role) values (auth_id, addr, p_role);
    return 'restored';
  end if;

  return 'invited';
end;
$$;

-- Remove someone's access. Their history stays. Owner only, never yourself, never the last owner.
create function public.remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr extensions.citext;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can remove people' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'You cannot remove yourself' using errcode = '42501';
  end if;
  update public.profiles set removed_at = now() where id = p_user and removed_at is null returning email into addr;
  if addr is null then
    raise exception 'No such team member' using errcode = 'P0002';
  end if;
  delete from public.allowed_emails where email = addr;
end;
$$;

-- Change someone's role. The profile trigger keeps at least one owner.
create function public.set_member_role(p_user uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr extensions.citext;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change roles' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user and removed_at is null returning email into addr;
  if addr is null then
    raise exception 'No such team member' using errcode = 'P0002';
  end if;
  update public.allowed_emails set role = p_role where email = addr;
end;
$$;

revoke all on function public.invite_member(text, public.user_role), public.remove_member(uuid),
  public.set_member_role(uuid, public.user_role) from public, anon;
grant execute on function public.invite_member(text, public.user_role), public.remove_member(uuid),
  public.set_member_role(uuid, public.user_role) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Error log. Server errors (instrumentation.ts) and browser errors (error boundaries) arrive through
--    log_app_error(), which anyone may call, so it trims, masks tokens, groups repeats and caps volume.
-- ---------------------------------------------------------------------------
create table public.app_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null,
  source text not null check (source in ('server', 'browser')),
  path text,
  message text not null,
  digest text,
  detail text,
  user_id uuid references public.profiles (id) on delete set null,
  count int not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create unique index app_errors_open_fingerprint on public.app_errors (fingerprint) where resolved_at is null;
create index app_errors_last_seen_idx on public.app_errors (last_seen_at desc);

alter table public.app_errors enable row level security;
create policy "members read" on public.app_errors for select to authenticated using (private.is_member());
create policy "members resolve" on public.app_errors for update to authenticated
  using (private.is_member()) with check (private.is_member());
create policy "owner deletes" on public.app_errors for delete to authenticated using (private.is_owner());
revoke insert, update on public.app_errors from anon, authenticated;
grant update (resolved_at, resolved_by) on public.app_errors to authenticated;

create function private.mask_path(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- Drop the query string and hide the secret tokens in public links.
  select left(regexp_replace(split_part(split_part(coalesce(p, ''), '?', 1), '#', 1),
                             '/(intake|proposal|report)/[^/]+', '/\1/[token]', 'g'), 300);
$$;

create function public.log_app_error(
  p_source text, p_path text, p_message text, p_digest text default null, p_detail text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  src text := case when p_source = 'server' then 'server' else 'browser' end;
  pth text := nullif(private.mask_path(p_path), '');
  msg text := left(coalesce(nullif(trim(p_message), ''), 'Unknown error'), 500);
  fp text;
begin
  -- Hard cap so a loop or a stranger cannot fill the database.
  if (select count(*) from public.app_errors where last_seen_at > now() - interval '1 hour') >= 200 then
    return;
  end if;
  fp := md5(src || '|' || coalesce(pth, '') || '|' || regexp_replace(msg, '[0-9a-f]{8,}|[0-9]+', '#', 'g'));

  update public.app_errors
  set count = count + 1, last_seen_at = now(), digest = coalesce(left(p_digest, 64), digest)
  where fingerprint = fp and resolved_at is null;
  if found then return; end if;

  insert into public.app_errors (fingerprint, source, path, message, digest, detail, user_id)
  values (fp, src, pth, msg, left(p_digest, 64), left(p_detail, 2000),
          case when private.is_member() then (select auth.uid()) end)
  on conflict (fingerprint) where resolved_at is null
  do update set count = public.app_errors.count + 1, last_seen_at = now();
end;
$$;

revoke all on function public.log_app_error(text, text, text, text, text) from public;
grant execute on function public.log_app_error(text, text, text, text, text) to anon, authenticated, service_role;

select cron.schedule('app-errors-cleanup', '20 3 * * *',
  $$delete from public.app_errors where (resolved_at is not null and resolved_at < now() - interval '30 days') or last_seen_at < now() - interval '90 days'$$);

-- ---------------------------------------------------------------------------
-- 3. Health. Figures an Edge Function collects (Worker requests from Cloudflare) land in
--    health_metrics; health_summary() adds what Postgres knows about itself.
-- ---------------------------------------------------------------------------
create table public.health_metrics (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.health_metrics enable row level security;
create policy "members read" on public.health_metrics for select to authenticated using (private.is_member());

create function public.monitor_record_health(p_key text, p_value jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.health_metrics (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
$$;
revoke all on function public.monitor_record_health(text, jsonb) from public, anon, authenticated;
grant execute on function public.monitor_record_health(text, jsonb) to service_role;

create function public.health_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  madrid_today timestamptz := date_trunc('day', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid';
  jobs jsonb := '[]';
  failed_calls int;
  storage_bytes bigint;
begin
  if not private.is_member() then
    raise exception 'Members only' using errcode = '42501';
  end if;

  -- Each scheduled job with its last cron run, and for jobs that call an Edge Function, the function's own result.
  begin
    select coalesce(jsonb_agg(row_to_json(j) order by j.name), '[]') into jobs
    from (
      select c.jobname as name, c.schedule, c.active,
             d.status as cron_status, d.start_time as cron_at, left(d.return_message, 200) as cron_message,
             r.ok as run_ok, r.finished_at as run_at, r.detail as run_detail
      from cron.job c
      left join lateral (
        select x.status, x.start_time, x.return_message from cron.job_run_details x
        where x.jobid = c.jobid order by x.start_time desc limit 1
      ) d on true
      left join lateral (
        select y.ok, coalesce(y.finished_at, y.started_at) as finished_at, y.detail from public.job_runs y
        where y.job = c.jobname order by y.started_at desc limit 1
      ) r on true
    ) j;
  exception when undefined_table or undefined_column then
    jobs := '[]';
  end;

  begin
    select count(*) into failed_calls from net._http_response
    where created > now() - interval '24 hours' and (status_code >= 400 or timed_out or error_msg is not null);
  exception when undefined_table or undefined_column then
    failed_calls := null;
  end;

  begin
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into storage_bytes from storage.objects o;
  exception when undefined_table or undefined_column then
    storage_bytes := null;
  end;

  return jsonb_build_object(
    'checked_at', now(),
    'jobs', jobs,
    'function_runs_today', (select count(*) from public.job_runs where started_at >= madrid_today),
    'function_failures_today', (select count(*) from public.job_runs where started_at >= madrid_today and ok is false),
    'failed_calls_24h', failed_calls,
    'errors_open', (select count(*) from public.app_errors where resolved_at is null),
    'errors_24h', (select coalesce(sum(count), 0) from public.app_errors where last_seen_at > now() - interval '24 hours'),
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', storage_bytes,
    'metrics', (select coalesce(jsonb_object_agg(m.key, m.value || jsonb_build_object('updated_at', m.updated_at)), '{}') from public.health_metrics m)
  );
end;
$$;

revoke all on function public.health_summary() from public, anon;
grant execute on function public.health_summary() to authenticated;
