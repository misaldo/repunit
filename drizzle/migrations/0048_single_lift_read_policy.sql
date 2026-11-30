-- REPUNIT 0048: consolidate lift SELECT permissions into one policy without broadening access.

begin;

create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.is_lift_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role in ('admin'::public.app_role, 'moderator'::public.app_role)
    );
$$;
revoke all on function private.is_lift_moderator() from public, anon, authenticated;
grant execute on function private.is_lift_moderator() to anon, authenticated;

drop policy if exists "lifts verified public read" on public.lifts;
drop policy if exists "lifts own read" on public.lifts;
drop policy if exists "lifts moderators read" on public.lifts;

create policy "lifts verified owner or moderator read"
on public.lifts for select to public
using (
  status = 'VERIFIED'
  or user_id = (select auth.uid())
  or (select private.is_lift_moderator())
);

commit;
