begin;
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_roster'
      and column_name='bodyweight_kg' and is_nullable='YES'
  ) then raise exception 'bodyweight must remain stored for history but be nullable for new rosters'; end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_roster'
      and column_name='pre_battle_rating' and is_nullable='YES'
  ) then raise exception 'unknown pre-battle strength must be nullable'; end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battle_matchmaking_queue'
      and column_name='battle_rating' and is_nullable='YES'
  ) then raise exception 'unknown queued strength must be nullable'; end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='crew_battles'
      and column_name='competitive_scoring' and column_default like '%false%'
  ) then raise exception 'historical Battle scoring default is missing'; end if;

  if to_regprocedure('public.crew_battle_competitive_score_v1(uuid)') is null
    then raise exception 'legacy competitive scorer was not retained'; end if;

  if has_function_privilege('authenticated','public.crew_battle_roster_snapshot(uuid)','EXECUTE')
    then raise exception 'authenticated can execute internal roster helper'; end if;

  if has_function_privilege('authenticated','public.crew_battle_team_rating(uuid)','EXECUTE')
    then raise exception 'authenticated can execute internal rating helper'; end if;

  if not has_function_privilege('authenticated','public.join_crew_battle_matchmaking(uuid)','EXECUTE')
    then raise exception 'authenticated cannot execute matchmaking RPC'; end if;

  if position('bodyweight_kg' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) > 0
    then raise exception 'new competitive scorer still uses bodyweight'; end if;

  if position('crew_battle_competitive_score_v1' in pg_get_functiondef('public.crew_battle_competitive_score(uuid)'::regprocedure)) = 0
    then raise exception 'new scorer does not delegate legacy Battles'; end if;

  if position('count(l.weight_kg) = 0 then null' in lower(pg_get_functiondef('public.crew_battle_roster_snapshot(uuid)'::regprocedure))) = 0
    then raise exception 'members without verified lifts are not marked unknown'; end if;

  if position('cardinality(q.roster_user_ids) = own_size' in pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure)) > 0
    then raise exception 'matchmaking still requires equal roster sizes'; end if;

  if position('cardinality(challenger_roster) <> cardinality(opponent_roster)' in pg_get_functiondef('public.challenge_crew_competitive(uuid,uuid)'::regprocedure)) > 0
    then raise exception 'direct challenge still requires equal roster sizes'; end if;

  if position('then 0.25' in lower(pg_get_functiondef('public.join_crew_battle_matchmaking(uuid)'::regprocedure))) = 0
    then raise exception 'unknown strength is not neutral in matchmaking'; end if;
end $$;
rollback;
