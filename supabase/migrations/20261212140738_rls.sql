-- Row Level Security for every Phase 1 table.
--   business data : members (owner + partner) read/insert/update; only owner deletes
--   settings      : members read; only owner writes
--   integrations  : owner only (partner cannot see integration settings)
--   approval_log  : insert + select only; UPDATE/DELETE/TRUNCATE blocked by trigger and grants
--   stripe_events : no client access at all (Edge Functions use the service role)

do $$
declare
  t text;
begin
  -- Business data
  foreach t in array array[
    'clients', 'contacts', 'touches', 'intake_responses', 'assets', 'documents',
    'sites', 'checklist_items', 'edit_requests', 'monthly_reports', 'proposals',
    'payments', 'subscriptions', 'reserve_transfers', 'goals_weekly', 'goals_daily',
    'alerts', 'activity'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (private.is_member())', t);
    execute format('create policy "members insert" on public.%I for insert to authenticated with check (private.is_member())', t);
    execute format('create policy "members update" on public.%I for update to authenticated using (private.is_member()) with check (private.is_member())', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using (private.is_owner())', t);
  end loop;

  -- Settings: everyone reads, owner writes
  foreach t in array array['packages', 'plan', 'checklist_templates', 'app_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (private.is_member())', t);
    execute format('create policy "owner writes" on public.%I for all to authenticated using (private.is_owner()) with check (private.is_owner())', t);
  end loop;
end
$$;

-- Integrations: owner only, read and write.
alter table public.integrations enable row level security;
create policy "owner only" on public.integrations
  for all to authenticated using (private.is_owner()) with check (private.is_owner());

-- Stripe events: RLS on, no policies -> invisible to anon/authenticated.
alter table public.stripe_events enable row level security;

-- ---------------------------------------------------------------------------
-- Approval log: append-only, enforced three ways.
-- ---------------------------------------------------------------------------
alter table public.approval_log enable row level security;

create policy "members read" on public.approval_log
  for select to authenticated using (private.is_member());

-- A person can only log an approval in their own name.
create policy "members append own approvals" on public.approval_log
  for insert to authenticated
  with check (private.is_member() and approved_by = (select auth.uid()));
-- No UPDATE or DELETE policy exists, so RLS rejects them for authenticated users.

revoke update, delete, truncate on public.approval_log from anon, authenticated, service_role;

create function private.approval_log_is_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'approval_log is append-only: % is not allowed', tg_op
    using errcode = '42501';
end;
$$;

-- Fires for every role, including service_role and table owners.
create trigger approval_log_no_update_delete
  before update or delete on public.approval_log
  for each row execute function private.approval_log_is_append_only();

create trigger approval_log_no_truncate
  before truncate on public.approval_log
  for each statement execute function private.approval_log_is_append_only();

-- ---------------------------------------------------------------------------
-- Storage: one private bucket; files reachable only through signed URLs.
-- Object paths start with the client id: <client_id>/<category>/<file>.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('client-files', 'client-files', false, 104857600)   -- 100 MB (interview recordings)
on conflict (id) do nothing;

create policy "members read client files" on storage.objects
  for select to authenticated using (bucket_id = 'client-files' and private.is_member());
create policy "members upload client files" on storage.objects
  for insert to authenticated with check (bucket_id = 'client-files' and private.is_member());
create policy "members update client files" on storage.objects
  for update to authenticated using (bucket_id = 'client-files' and private.is_member());
create policy "owner deletes client files" on storage.objects
  for delete to authenticated using (bucket_id = 'client-files' and private.is_owner());
