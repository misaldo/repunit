-- REPUNIT 0056: gym entries only require a name and city.
begin;
alter table public.gyms alter column country drop not null;
drop index if exists public.gyms_identity_unique_idx;
create unique index gyms_identity_unique_idx
  on public.gyms (
    lower(btrim(name)),
    lower(btrim(city)),
    coalesce(lower(btrim(country)), '')
  );
commit;
notify pgrst, 'reload schema';