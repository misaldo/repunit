-- REPUNIT 0054: global, community-maintained gym catalog for Crew discovery.
begin;

create table if not exists public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  city text not null check (char_length(btrim(city)) between 2 and 100),
  country text not null check (char_length(btrim(country)) between 2 and 100),
  address text,
  source text not null default 'community' check (source in ('community', 'openstreetmap')),
  source_ref text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists gyms_identity_unique_idx
  on public.gyms (lower(btrim(name)), lower(btrim(city)), lower(btrim(country)));

create index if not exists gyms_name_prefix_idx
  on public.gyms (lower(name) text_pattern_ops);

alter table public.crews
  add column if not exists gym_id uuid references public.gyms(id) on delete restrict;

create index if not exists crews_public_by_gym_idx
  on public.crews (gym_id, created_at desc)
  where is_public = true;

alter table public.gyms enable row level security;

drop policy if exists "gyms are visible to signed-in users" on public.gyms;
create policy "gyms are visible to signed-in users"
  on public.gyms for select to authenticated
  using (true);

drop policy if exists "signed-in users can add gyms" on public.gyms;
create policy "signed-in users can add gyms"
  on public.gyms for insert to authenticated
  with check (created_by = (select auth.uid()));

revoke all on public.gyms from anon, public;
grant select, insert on public.gyms to authenticated;
grant all on public.gyms to service_role;

create or replace function public.require_crew_gym_on_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.gym_id is null then
    raise exception 'Choose a gym before creating your Crew';
  end if;
  return new;
end;
$$;

drop trigger if exists crews_require_gym_on_insert on public.crews;
create trigger crews_require_gym_on_insert
  before insert on public.crews
  for each row execute function public.require_crew_gym_on_insert();

commit;
notify pgrst, 'reload schema';
