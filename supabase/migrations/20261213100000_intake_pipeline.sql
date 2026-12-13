-- M2: clients, pipeline and intake.
--
-- 1. Won and later stages need a package (the app also asks for deposit and mandate status).
-- 2. Timeline: touches, documents, payments and approvals write to public.activity.
-- 3. Public intake form: the client has no login, so everything goes through four
--    SECURITY DEFINER functions that check the token, its expiry and that it is not
--    yet submitted. Anonymous callers can read nothing else: intake_responses stays
--    members-only under RLS.
-- 4. Intake uploads: anonymous INSERT into storage under intake/<token>/ while the token
--    is open. No anonymous read, update or delete: files are only reachable by signed URL.

-- ---------------------------------------------------------------------------
-- 1. Stage rules
-- ---------------------------------------------------------------------------
alter table public.clients
  add constraint won_needs_package
  check (stage not in ('won', 'building', 'live') or package_id is not null);

create index clients_stage_idx on public.clients (stage);
create index touches_client_at_idx on public.touches (client_id, at desc);
create index activity_client_at_idx on public.activity (client_id, at desc);
create index assets_client_idx on public.assets (client_id);
create index documents_client_idx on public.documents (client_id);
create index intake_client_idx on public.intake_responses (client_id);

-- ---------------------------------------------------------------------------
-- 2. Timeline triggers
-- TG_ARGV[0] is the activity kind; the remaining arguments are the columns copied
-- into the payload. The actor is the signed-in user, or the row's own author column.
-- ---------------------------------------------------------------------------
create function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_json jsonb := to_jsonb(new);
  keys text[] := tg_argv[1:array_upper(tg_argv, 1)];
begin
  if new.client_id is null then
    return new;
  end if;
  insert into public.activity (client_id, kind, payload, actor)
  values (
    new.client_id,
    tg_argv[0],
    coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(row_json) e where e.key = any (keys)), '{}'),
    coalesce(
      (select auth.uid()),
      (row_json ->> 'by')::uuid,
      (row_json ->> 'uploaded_by')::uuid,
      (row_json ->> 'approved_by')::uuid
    )
  );
  return new;
end;
$$;

create trigger touches_activity after insert on public.touches
  for each row execute function private.log_activity('touch', 'id', 'channel', 'note', 'at');
create trigger documents_activity after insert on public.documents
  for each row execute function private.log_activity('document_added', 'id', 'title', 'category');
create trigger payments_activity after insert on public.payments
  for each row execute function private.log_activity('payment', 'id', 'kind', 'source', 'amount_cents', 'factura_number');
create trigger approval_log_activity after insert on public.approval_log
  for each row execute function private.log_activity('approval', 'id', 'action_type', 'result');

-- ---------------------------------------------------------------------------
-- 3. Public intake API
-- ---------------------------------------------------------------------------

-- True while a token can still be written to: it exists, has not expired and is not submitted.
create function private.intake_token_open(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.intake_responses r
    where r.token = p_token and r.expires_at > now() and r.submitted_at is null
  );
$$;

revoke all on function private.intake_token_open(text) from public;
grant execute on function private.intake_token_open(text) to anon, authenticated;

-- What the form needs to render. Returns null for an unknown or expired token.
create function public.intake_get(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.intake_responses;
  business text;
begin
  select * into r from public.intake_responses where token = p_token and expires_at > now();
  if not found then
    return null;
  end if;
  select c.business_name into business from public.clients c where c.id = r.client_id;
  return jsonb_build_object(
    'business_name', business,
    'data', r.data,
    'completed_pct', r.completed_pct,
    'submitted', r.submitted_at is not null,
    'expires_at', r.expires_at,
    'uploads', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'name', a.meta ->> 'original_name') order by a.uploaded_at)
      from public.assets a
      where a.client_id = r.client_id and a.meta ->> 'intake_id' = r.id::text
    ), '[]')
  );
end;
$$;

-- Saves progress; with p_submit it also locks the form, copies the business details the
-- hub does not have yet onto the client, moves a Won client to Building, logs the timeline
-- and raises an alert for the relationship holder. Returns false if the token is not open.
create function public.intake_save(p_token text, p_data jsonb, p_completed_pct int, p_submit boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.intake_responses;
  c public.clients;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 65536 then
    raise exception 'Invalid intake data' using errcode = '22023';
  end if;

  select * into r from public.intake_responses
  where token = p_token and expires_at > now() and submitted_at is null
  for update;
  if not found then
    return false;
  end if;

  update public.intake_responses
  set data = p_data,
      completed_pct = greatest(0, least(100, coalesce(p_completed_pct, 0))),
      submitted_at = case when p_submit then now() end,
      updated_at = now()
  where id = r.id;

  if p_submit then
    update public.clients
    set fiscal_name        = coalesce(nullif(fiscal_name, ''), nullif(left(p_data ->> 'fiscal_name', 200), '')),
        nif                = coalesce(nullif(nif, ''), nullif(left(p_data ->> 'nif', 32), '')),
        registered_address = coalesce(nullif(registered_address, ''), nullif(left(p_data ->> 'registered_address', 400), '')),
        phone              = coalesce(nullif(phone, ''), nullif(left(p_data ->> 'phone', 32), '')),
        whatsapp           = coalesce(nullif(whatsapp, ''), nullif(left(p_data ->> 'whatsapp', 32), '')),
        stage              = case when stage = 'won' then 'building'::public.pipeline_stage else stage end
    where id = r.client_id
    returning * into c;

    insert into public.activity (client_id, kind, payload)
    values (r.client_id, 'intake_submitted', jsonb_build_object('intake_id', r.id, 'completed_pct', p_completed_pct));

    insert into public.alerts (rule, severity, client_id, entity_ref, dedupe_key, message, link)
    values ('intake_submitted', 'info', r.client_id, 'intake:' || r.id, 'intake_submitted:' || r.id,
            c.business_name || ' submitted the intake form', '/clients/' || c.slug || '/intake')
    on conflict do nothing;
  end if;

  return true;
end;
$$;

-- Records a file the client has just uploaded to intake/<token>/ as a logo or photo asset.
create function public.intake_register_upload(p_token text, p_kind text, p_path text, p_meta jsonb default '{}')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.intake_responses;
  prefix text := 'intake/' || p_token || '/';
  n int;
  colors jsonb := '[]';
  asset_id uuid;
begin
  select * into r from public.intake_responses
  where token = p_token and expires_at > now() and submitted_at is null;
  if not found then
    return null;
  end if;
  if p_kind not in ('logo', 'photo') then
    raise exception 'Unknown upload kind' using errcode = '22023';
  end if;
  if left(p_path, length(prefix)) <> prefix or position('..' in p_path) > 0 then
    raise exception 'Upload path outside this intake' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'client-files' and o.name = p_path) then
    raise exception 'Upload not found' using errcode = '22023';
  end if;

  select count(*) into n from public.assets a
  where a.client_id = r.client_id and a.meta ->> 'intake_id' = r.id::text;
  if n >= 30 then
    raise exception 'Too many uploads for one intake' using errcode = '22023';
  end if;

  if jsonb_typeof(p_meta -> 'colors') = 'array' then
    select coalesce(jsonb_agg(lower(v)), '[]') into colors
    from (select v from jsonb_array_elements_text(p_meta -> 'colors') v where v ~* '^#[0-9a-f]{6}$' limit 8) s;
  end if;

  insert into public.assets (client_id, kind, path, is_real_and_approved, meta)
  values (
    r.client_id,
    p_kind::public.asset_kind,
    p_path,
    false,
    jsonb_strip_nulls(jsonb_build_object(
      'source', 'intake',
      'intake_id', r.id,
      'original_name', left(p_meta ->> 'original_name', 200),
      'width', case when p_meta ->> 'width' ~ '^\d{1,5}$' then (p_meta ->> 'width')::int end,
      'height', case when p_meta ->> 'height' ~ '^\d{1,5}$' then (p_meta ->> 'height')::int end,
      'colors', case when jsonb_array_length(colors) > 0 then colors end
    ))
  )
  on conflict (path) do nothing
  returning id into asset_id;

  return asset_id;
end;
$$;

-- Lets the client take back an upload before submitting. The stored file is left in place.
create function public.intake_remove_upload(p_token text, p_asset_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.intake_responses;
begin
  select * into r from public.intake_responses
  where token = p_token and expires_at > now() and submitted_at is null;
  if not found then
    return false;
  end if;
  delete from public.assets a
  where a.id = p_asset_id and a.client_id = r.client_id and a.meta ->> 'intake_id' = r.id::text;
  return found;
end;
$$;

revoke all on function public.intake_get(text) from public;
revoke all on function public.intake_save(text, jsonb, int, boolean) from public;
revoke all on function public.intake_register_upload(text, text, text, jsonb) from public;
revoke all on function public.intake_remove_upload(text, uuid) from public;
grant execute on function public.intake_get(text) to anon, authenticated;
grant execute on function public.intake_save(text, jsonb, int, boolean) to anon, authenticated;
grant execute on function public.intake_register_upload(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.intake_remove_upload(text, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Intake uploads: write-only for anonymous clients, inside their own token folder.
-- ---------------------------------------------------------------------------
create policy "intake uploads with an open token" on storage.objects
  for insert to anon
  with check (
    bucket_id = 'client-files'
    and (storage.foldername(name))[1] = 'intake'
    and private.intake_token_open((storage.foldername(name))[2])
    and lower(storage.extension(name)) in ('webp', 'jpg', 'jpeg', 'png', 'svg', 'pdf')
  );
