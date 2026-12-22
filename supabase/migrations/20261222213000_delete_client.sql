-- Removing a client or prospect. Owner only, in one step, and never once there is money or a signed deal:
-- those records have to stay. Every removal leaves an entry in the approval log.

-- The approval log stays append-only. One exception, and only for the foreign key: when a client is deleted,
-- "on delete set null" has to clear the link to it. Nothing else in the entry may change, and the client must
-- already be gone, so nobody can use this to unlink an entry from a client that still exists.
create or replace function private.approval_log_is_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.client_id is not null and new.client_id is null
      and (to_jsonb(new) - 'client_id') = (to_jsonb(old) - 'client_id')
      and not exists (select 1 from public.clients c where c.id = old.client_id)
    then
      return new;
    end if;
  end if;
  raise exception 'approval_log is append-only: % is not allowed', tg_op
    using errcode = '42501';
end;
$$;

-- Runs as the caller, so row-level security still applies: "owner deletes" on clients is the real lock.
create function public.delete_client(p_client uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c public.clients;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can delete a client' using errcode = '42501';
  end if;
  select * into c from public.clients where id = p_client for update;
  if not found then
    return 'not_found';
  end if;
  if exists (select 1 from public.payments where client_id = p_client)
    or exists (select 1 from public.subscriptions where client_id = p_client)
    or exists (select 1 from public.proposals where client_id = p_client and status = 'accepted')
  then
    return 'has_money';
  end if;
  delete from public.clients where id = p_client;
  insert into public.approval_log (action_type, approved, approved_by, result, result_ref)
  values ('client_deleted', jsonb_build_object('business_name', c.business_name, 'stage', c.stage), (select auth.uid()), 'done', 'clients:' || p_client);
  return 'deleted';
end;
$$;

revoke all on function public.delete_client(uuid) from public, anon;
grant execute on function public.delete_client(uuid) to authenticated;
