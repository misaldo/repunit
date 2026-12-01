-- REPUNIT 0055: cache OpenStreetMap gym lookups and enforce Nominatim's global rate limit.
begin;

alter table public.gyms
  add column if not exists country_code text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create unique index if not exists gyms_osm_source_ref_unique_idx
  on public.gyms (source_ref)
  where source_ref is not null;

create table if not exists public.gym_search_cache (
  query_key text primary key,
  results jsonb not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.gym_search_throttle (
  id smallint primary key default 1 check (id = 1),
  last_request_at timestamptz not null
);

insert into public.gym_search_throttle (id, last_request_at)
values (1, now() - interval '2 seconds')
on conflict (id) do nothing;

alter table public.gym_search_cache enable row level security;
alter table public.gym_search_throttle enable row level security;

revoke all on public.gym_search_cache, public.gym_search_throttle from public, anon, authenticated;
grant all on public.gym_search_cache, public.gym_search_throttle to service_role;

create or replace function public.reserve_nominatim_search_slot()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  previous_request timestamptz;
  current_request timestamptz := clock_timestamp();
begin
  select last_request_at
    into previous_request
    from public.gym_search_throttle
    where id = 1
    for update;

  if previous_request is not null
     and current_request - previous_request < interval '1 second' then
    return false;
  end if;

  update public.gym_search_throttle
    set last_request_at = current_request
    where id = 1;

  return true;
end;
$$;

revoke all on function public.reserve_nominatim_search_slot() from public, anon, authenticated;
grant execute on function public.reserve_nominatim_search_slot() to service_role;

commit;
notify pgrst, 'reload schema';
