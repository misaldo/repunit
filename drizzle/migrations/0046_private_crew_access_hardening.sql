-- REPUNIT 0046: enforce private Crew visibility in table reads and legacy leaderboard RPC.
-- Invite previews remain public only when the caller has the invite code.

begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_crew_member(_crew uuid, _user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and _user = auth.uid()
    and exists (
      select 1
      from public.crew_members cm
      where cm.crew_id = _crew
        and cm.user_id = auth.uid()
    );
$$;
revoke all on function private.is_crew_member(uuid,uuid) from public, anon;
grant execute on function private.is_crew_member(uuid,uuid) to authenticated;

create or replace function public.is_crew_member(_crew uuid, _user uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select private.is_crew_member(_crew, _user);
$$;
revoke all on function public.is_crew_member(uuid,uuid) from public, anon;
grant execute on function public.is_crew_member(uuid,uuid) to authenticated;

-- Private Crews are visible only to their members/owners; public Crews remain discoverable.
drop policy if exists "crews read" on public.crews;
create policy "crews read"
on public.crews for select to authenticated
using (
  is_public = true
  or owner_id = auth.uid()
  or private.is_crew_member(id, auth.uid())
);

-- Member lists follow the same visibility rule; a user can always see their own membership row.
drop policy if exists "members read" on public.crew_members;
create policy "members read"
on public.crew_members for select to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1
    from public.crews c
    where c.id = crew_id
      and c.is_public = true
  )
  or private.is_crew_member(crew_id, auth.uid())
);

-- The legacy leaderboard RPC is public for global/public Crews, but RLS now
-- ensures a caller cannot enumerate a private Crew's members or lifts.
create or replace function public.leaderboard(
  _exercise public.exercise,
  _crew uuid default null,
  _since date default null
)
returns table(
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  weight_kg numeric,
  reps integer,
  status public.lift_status,
  lift_id uuid,
  lifted_on date
)
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from (
    select distinct on (l.user_id)
      l.user_id,
      p.username,
      p.display_name,
      p.avatar_url,
      l.weight_kg,
      l.reps,
      l.status,
      l.id,
      l.lifted_on
    from public.lifts l
    join public.profiles p on p.id = l.user_id
    where l.exercise = _exercise
      and l.status = 'VERIFIED'
      and (
        _crew is null
        or exists (
          select 1
          from public.crew_members m
          where m.crew_id = _crew
            and m.user_id = l.user_id
        )
      )
      and (_since is null or l.lifted_on >= _since)
    order by l.user_id, l.weight_kg desc, l.reps desc, l.lifted_on asc
  ) ranked
  order by weight_kg desc, reps desc
  limit 100;
$$;
revoke all on function public.leaderboard(public.exercise,uuid,date) from public, anon;
grant execute on function public.leaderboard(public.exercise,uuid,date) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
