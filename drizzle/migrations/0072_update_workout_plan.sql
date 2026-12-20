begin;

create or replace function public.update_workout_plan(
  _plan_id uuid, _title text, _day text, _visibility text, _exercises jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if _exercises is null or jsonb_typeof(_exercises) <> 'array' then
    raise exception 'Exercises must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(_exercises) not between 1 and 100 then
    raise exception 'Provide between 1 and 100 exercises' using errcode = '22023';
  end if;
  update public.workout_plans
  set title = _title, workout_day = _day, visibility = _visibility
  where id = _plan_id and user_id = auth.uid();
  if not found then
    raise exception 'Workout not found or access denied' using errcode = '42501';
  end if;
  delete from public.workout_plan_exercises where plan_id = _plan_id;
  insert into public.workout_plan_exercises
    (plan_id, exercise_name, sets, reps, rest_seconds, notes, position)
  select _plan_id, item->>'exercise_name', (item->>'sets')::integer,
    item->>'reps', (item->>'rest_seconds')::integer, item->>'notes', (ordinality - 1)::integer
  from jsonb_array_elements(_exercises) with ordinality as entries(item, ordinality);
end;
$$;

revoke all on function public.update_workout_plan(uuid,text,text,text,jsonb) from public, anon;
grant execute on function public.update_workout_plan(uuid,text,text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
