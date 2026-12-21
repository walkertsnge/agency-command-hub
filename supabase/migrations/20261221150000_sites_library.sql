-- Sites library: every build by phase (design, in progress, demo, live, archived), with its design file,
-- a preview picture and the template it started from; and the template library the builds pick from.

-- ---------------------------------------------------------------------------
-- 1. Templates (Framer or Figma designs we can start a build from)
-- ---------------------------------------------------------------------------
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  source text not null default 'framer' check (source in ('framer', 'figma', 'webflow', 'other')),
  url text check (url is null or url ~* '^https?://'),
  preview_path text,
  verticals text[] not null default '{}'
    check (verticals <@ array['renovation', 'clinic', 'villa_rental', 'legal', 'leisure', 'restaurant', 'other']),
  styles text[] not null default '{}',
  pages text[] not null default '{}',
  notes text check (notes is null or length(notes) <= 2000),
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.templates is 'Design templates a build can start from. Licence terms of bought packs apply.';
create trigger templates_updated_at before update on public.templates for each row execute function private.touch_updated_at();

alter table public.templates enable row level security;
create policy "members read" on public.templates for select to authenticated using (private.is_member());
create policy "members add" on public.templates for insert to authenticated with check (private.is_member());
create policy "members edit" on public.templates for update to authenticated using (private.is_member()) with check (private.is_member());
create policy "owner deletes" on public.templates for delete to authenticated using (private.is_owner());

-- ---------------------------------------------------------------------------
-- 2. Library fields on each build
-- ---------------------------------------------------------------------------
alter table public.sites
  add column phase text check (phase in ('design', 'building', 'demo', 'live', 'archived')),
  add column design_url text check (design_url is null or design_url ~* '^https?://'),
  add column preview_path text,
  add column template_id uuid references public.templates (id) on delete set null,
  add column tags text[] not null default '{}',
  -- When someone last worked on the build. Not updated_at: the monitor touches that every few minutes.
  add column worked_at timestamptz not null default now();
create index sites_template_idx on public.sites (template_id);
update public.sites set worked_at = greatest(created_at, coalesce(brief_generated_at, created_at));

update public.sites s
set phase = case
  when s.status <> 'active' then 'archived'
  when s.kind = 'demo' then 'demo'
  when exists (select 1 from public.clients c where c.id = s.client_id and c.stage = 'live') then 'live'
  else 'building'
end;
alter table public.sites alter column phase set not null;

-- A new build starts as a demo or in progress unless told otherwise. Archiving stops the monitor
-- (it only checks active sites); bringing a build back starts it again.
create function private.site_phase()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.phase is null then
    new.phase := case when new.kind = 'demo' then 'demo' else 'building' end;
  end if;
  if tg_op = 'INSERT' or new.phase is distinct from old.phase then
    new.status := case when new.phase = 'archived' then 'archived' else 'active' end;
  end if;
  return new;
end;
$$;
create trigger sites_phase before insert or update of phase on public.sites
  for each row execute function private.site_phase();

create function private.site_worked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.worked_at := now();
  return new;
end;
$$;
create trigger sites_worked before update of phase, label, design_url, preview_path, template_id, tags, prod_url,
  design_decision, design_notes, brief_md on public.sites
  for each row execute function private.site_worked();

-- Ticking the build checklist counts as work on the build.
create function private.checklist_worked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.sites set worked_at = now() where id = new.site_id;
  return null;
end;
$$;
create trigger checklist_worked after update of done on public.checklist_items
  for each row when (old.done is distinct from new.done) execute function private.checklist_worked();

-- When a client goes live, their builds in progress are live too.
create function private.client_live_sites()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stage = 'live' and old.stage is distinct from 'live' then
    update public.sites set phase = 'live'
    where client_id = new.id and kind = 'production' and phase = 'building';
  end if;
  return null;
end;
$$;
create trigger clients_live_sites after update of stage on public.clients
  for each row execute function private.client_live_sites();

-- ---------------------------------------------------------------------------
-- 3. Preview pictures: a private bucket, images only, read through signed URLs.
--    Paths: builds/<site id>/<file> and templates/<template id>/<file>.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library', 'library', false, 10485760, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "members read library" on storage.objects
  for select to authenticated using (bucket_id = 'library' and private.is_member());
create policy "members upload library" on storage.objects
  for insert to authenticated with check (bucket_id = 'library' and private.is_member());
create policy "members update library" on storage.objects
  for update to authenticated using (bucket_id = 'library' and private.is_member());
create policy "owner deletes library" on storage.objects
  for delete to authenticated using (bucket_id = 'library' and private.is_owner());
