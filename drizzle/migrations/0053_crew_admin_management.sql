-- REPUNIT 0053: secure Crew admin delegation and member removal.
begin;

-- Enforce the one-Crew-per-user product rule at the database level.
create unique index if not exists crew_members_one_crew_per_user_idx on public.crew_members(user_id);

create or replace function public.manage_crew_member(_crew uuid, _member uuid, _action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  crew_owner uuid;
  target_role text;
begin
  if actor is null then raise exception 'Sign in required'; end if;
  select owner_id into crew_owner from public.crews where id = _crew for update;
  if crew_owner is null then raise exception 'Crew not found'; end if;
  if not exists (select 1 from public.crew_members where crew_id=_crew and user_id=actor and role='admin') then
    raise exception 'Only Crew admins can manage members';
  end if;
  if _member = crew_owner or _member = actor then raise exception 'This member cannot be changed'; end if;
  select role into target_role from public.crew_members where crew_id=_crew and user_id=_member for update;
  if target_role is null then raise exception 'Member not found'; end if;

  if _action in ('make_admin','remove_admin') then
    if actor <> crew_owner then raise exception 'Only the Crew owner can change admin roles'; end if;
    if _action='make_admin' then
      update public.crew_members set role='admin' where crew_id=_crew and user_id=_member;
    else
      update public.crew_members set role='member' where crew_id=_crew and user_id=_member and role='admin';
    end if;
  elsif _action='kick' then
    if target_role='admin' and actor <> crew_owner then raise exception 'Only the Crew owner can remove another admin'; end if;
    delete from public.crew_members where crew_id=_crew and user_id=_member;
  else
    raise exception 'Unsupported member action';
  end if;
end;
$$;

revoke all on function public.manage_crew_member(uuid, uuid, text) from public;
revoke all on function public.manage_crew_member(uuid, uuid, text) from anon;
grant execute on function public.manage_crew_member(uuid, uuid, text) to authenticated;

commit;
notify pgrst, 'reload schema';
