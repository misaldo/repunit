-- Allow Total volume crew challenges and calculate their winner correctly.
-- Total volume follows the app's existing score rule: sum(weight_kg * reps)
-- for all VERIFIED lifts by each crew member during the battle window.

CREATE OR REPLACE FUNCTION public.challenge_crew(_challenger uuid, _opponent uuid, _category text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  battle_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to challenge a crew'; end if;
  if _challenger = _opponent then raise exception 'Choose a different crew'; end if;
  if _category not in ('bench','squat','deadlift','volume') then
    raise exception 'Invalid battle category';
  end if;
  if not exists(
    select 1 from public.crew_members
    where crew_id=_challenger and user_id=auth.uid() and role='admin'
  ) then
    raise exception 'Only your crew admins can send challenges';
  end if;
  if not exists(select 1 from public.crews where id=_opponent) then
    raise exception 'Crew not found';
  end if;

  insert into public.crew_battles(
    challenger_crew_id, opponent_crew_id, category, starts_at, ends_at,
    status, created_by, is_weekly
  )
  values (
    _challenger, _opponent, _category, date_trunc('day',now()),
    date_trunc('day',now()) + interval '7 days', 'pending', auth.uid(), false
  )
  returning id into battle_id;

  return battle_id;
end
$function$;

CREATE OR REPLACE FUNCTION public.complete_crew_battle(_battle uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  b record;
  left_total numeric := 0;
  right_total numeric := 0;
  winner uuid;
begin
  select * into b
  from public.crew_battles
  where id = _battle
  for update;

  if not found then raise exception 'Battle not found'; end if;
  if auth.uid() is null or not (
    public.is_crew_member(b.challenger_crew_id,auth.uid())
    or public.is_crew_member(b.opponent_crew_id,auth.uid())
  ) then
    raise exception 'Join one of the crews to finalize this battle';
  end if;
  if b.status in ('completed','cancelled','pending') or now() < b.ends_at then
    return;
  end if;

  if b.category = 'volume' then
    select coalesce(sum(member_total),0) into left_total
    from (
      select l.user_id, sum(l.weight_kg * coalesce(l.reps,1)) as member_total
      from public.lifts l
      join public.crew_members cm on cm.user_id=l.user_id
      where cm.crew_id=b.challenger_crew_id
        and l.status='VERIFIED'
        and l.lifted_on>=b.starts_at::date
        and l.lifted_on<b.ends_at::date
      group by l.user_id
    ) scores;

    select coalesce(sum(member_total),0) into right_total
    from (
      select l.user_id, sum(l.weight_kg * coalesce(l.reps,1)) as member_total
      from public.lifts l
      join public.crew_members cm on cm.user_id=l.user_id
      where cm.crew_id=b.opponent_crew_id
        and l.status='VERIFIED'
        and l.lifted_on>=b.starts_at::date
        and l.lifted_on<b.ends_at::date
      group by l.user_id
    ) scores;
  else
    select coalesce(sum(best_weight),0) into left_total
    from (
      select max(l.weight_kg) as best_weight
      from public.lifts l
      join public.crew_members cm on cm.user_id=l.user_id
      where cm.crew_id=b.challenger_crew_id
        and l.exercise::text=b.category
        and l.status='VERIFIED'
        and l.lifted_on>=b.starts_at::date
        and l.lifted_on<b.ends_at::date
      group by l.user_id
    ) scores;

    select coalesce(sum(best_weight),0) into right_total
    from (
      select max(l.weight_kg) as best_weight
      from public.lifts l
      join public.crew_members cm on cm.user_id=l.user_id
      where cm.crew_id=b.opponent_crew_id
        and l.exercise::text=b.category
        and l.status='VERIFIED'
        and l.lifted_on>=b.starts_at::date
        and l.lifted_on<b.ends_at::date
      group by l.user_id
    ) scores;
  end if;

  if left_total>right_total then
    winner:=b.challenger_crew_id;
  elsif right_total>left_total then
    winner:=b.opponent_crew_id;
  else
    winner:=null;
  end if;

  update public.crew_battles
  set status='completed', winner_crew_id=winner
  where id=_battle;

  if winner is not null then
    insert into public.crew_achievements(crew_id,achievement_key)
    values(winner,'crew_battle_winner:'||_battle::text)
    on conflict(crew_id,achievement_key) do nothing;
  end if;
end
$function$;
