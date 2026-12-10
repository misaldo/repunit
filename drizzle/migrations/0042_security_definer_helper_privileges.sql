-- REPUNIT 0042: keep SECURITY DEFINER membership helpers scoped to the caller.
-- These helpers are used by authenticated RLS policies and guarded RPCs only.
-- A caller must never be able to probe another user's role or private Crew membership.

begin;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and _user_id = auth.uid()
    and exists (
      select 1
      from public.user_roles
      where user_id = auth.uid()
        and role = _role
    );
$$;

create or replace function public.is_crew_member(_crew uuid, _user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and _user = auth.uid()
    and exists (
      select 1
      from public.crew_members
      where crew_id = _crew
        and user_id = auth.uid()
    );
$$;

revoke all on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;

revoke all on function public.is_crew_member(uuid, uuid) from public, anon;
grant execute on function public.is_crew_member(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
