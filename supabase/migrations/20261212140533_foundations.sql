-- M0 foundations: roles, helper functions, profiles and invite-only sign-up.
-- Authorisation lives here (RLS) and in server code, never in middleware.

create extension if not exists citext with schema extensions;

-- Helpers live in a schema PostgREST does not expose.
create schema if not exists private;
grant usage on schema private to authenticated, anon, service_role;

create type public.user_role as enum ('owner', 'partner');

-- ---------------------------------------------------------------------------
-- Invite list: only these addresses can create an account.
-- ---------------------------------------------------------------------------
create table public.allowed_emails (
  email extensions.citext primary key,
  role public.user_role not null,
  created_at timestamptz not null default now()
);
comment on table public.allowed_emails is
  'Invite list. A sign-up whose email is not here is rejected by private.handle_new_user().';

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext not null unique,
  full_name text,
  role public.user_role not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Role lookups used by every policy. SECURITY DEFINER so they can read profiles
-- without recursing through profiles' own RLS.
create function private.app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create function private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()));
$$;

create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
  );
$$;

revoke all on function private.app_role(), private.is_member(), private.is_owner() from public;
grant execute on function private.app_role(), private.is_member(), private.is_owner()
  to authenticated, service_role;
-- anon gets is_member()/is_owner() too so that policies evaluate to false instead of erroring.
grant execute on function private.is_member(), private.is_owner() to anon;

-- New auth user -> profile with the invited role, or reject the sign-up.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited public.user_role;
begin
  select a.role into invited from public.allowed_emails a where a.email = new.email::extensions.citext;
  if invited is null then
    raise exception 'Sign-up is invite-only' using errcode = '42501';
  end if;

  insert into public.profiles (id, email, full_name, role, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    invited,
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Generic updated_at maintenance.
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Only the owner may change anyone's role (including their own).
create function private.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and not private.is_owner()
     and (select auth.role()) <> 'service_role' then
    raise exception 'Only the owner can change roles' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role before update on public.profiles
  for each row execute function private.guard_profile_role();

alter table public.allowed_emails enable row level security;
alter table public.profiles enable row level security;

create policy "owner manages invites" on public.allowed_emails
  for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

create policy "members read profiles" on public.profiles
  for select to authenticated using (private.is_member());

create policy "self or owner updates profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or private.is_owner())
  with check (id = (select auth.uid()) or private.is_owner());

create policy "owner deletes profiles" on public.profiles
  for delete to authenticated using (private.is_owner());
