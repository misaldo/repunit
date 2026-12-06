-- REPUNIT 0061: leaving an active Crew Battle is an explicit forfeit.
begin;

create or replace function public.forfeit_crew_battle(_battle uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.crew_battles%rowtype;
  forfeiting_crew uuid;
  winning_crew uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to leave this Battle';
  end if;

  select * into b
  from public.crew_battles
  where id = _battle
  for update;

  if not found then
    raise exception 'Battle not found';
  end if;
  if b.status <> 'active' then
    raise exception 'Only an active Battle can be forfeited';
  end if;

  if exists (
    select 1 from public.crew_members
    where crew_id = b.challenger_crew_id and user_id = auth.uid() and role = 'admin'
  ) then
    forfeiting_crew := b.challenger_crew_id;
    winning_crew := b.opponent_crew_id;
  elsif exists (
    select 1 from public.crew_members
    where crew_id = b.opponent_crew_id and user_id = auth.uid() and role = 'admin'
  ) then
    forfeiting_crew := b.opponent_crew_id;
    winning_crew := b.challenger_crew_id;
  else
    raise exception 'Only a Crew admin can forfeit its Battle';
  end if;

  update public.crew_battles
  set status = 'completed', winner_crew_id = winning_crew
  where id = _battle and status = 'active';

  insert into public.crew_achievements(crew_id, achievement_key)
  values (winning_crew, 'crew_battle_winner:' || _battle::text)
  on conflict (crew_id, achievement_key) do nothing;
end;
$$;

grant execute on function public.forfeit_crew_battle(uuid) to authenticated;

commit;
notify pgrst, 'reload schema';
