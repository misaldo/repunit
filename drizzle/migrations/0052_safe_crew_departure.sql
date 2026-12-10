-- REPUNIT 0052: safe Crew departure and ownership handoff.
begin;

create or replace function public.leave_crew(_crew uuid, _new_owner uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_owner uuid;
  member_count integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to leave a Crew';
  end if;

  select owner_id into current_owner
  from public.crews
  where id = _crew
  for update;

  if current_owner is null then
    raise exception 'Crew not found';
  end if;

  if not exists (
    select 1 from public.crew_members
    where crew_id = _crew and user_id = auth.uid()
  ) then
    raise exception 'You are not a member of this Crew';
  end if;

  if current_owner = auth.uid() then
    select count(*) into member_count
    from public.crew_members
    where crew_id = _crew;

    if member_count > 1 then
      if _new_owner is null or _new_owner = auth.uid() or not exists (
        select 1 from public.crew_members
        where crew_id = _crew and user_id = _new_owner
      ) then
        raise exception 'Choose another current member to become Crew owner';
      end if;

      update public.crews set owner_id = _new_owner where id = _crew;
      update public.crew_members set role = 'member'
      where crew_id = _crew and user_id = auth.uid();
      update public.crew_members set role = 'admin'
      where crew_id = _crew and user_id = _new_owner;
    else
      delete from public.crews where id = _crew;
      return;
    end if;
  end if;

  delete from public.crew_members
  where crew_id = _crew and user_id = auth.uid();
end;
$$;

revoke all on function public.leave_crew(uuid, uuid) from public;
revoke all on function public.leave_crew(uuid, uuid) from anon;
grant execute on function public.leave_crew(uuid, uuid) to authenticated;

commit;
notify pgrst, 'reload schema';
