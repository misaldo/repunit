-- REPUNIT 0060: Crew Battles are started by direct Crew invitations, never automatic pairings.

begin;

-- Keep the existing RPC safe for older clients, but stop it from generating matchups.
create or replace function public.ensure_weekly_crew_battles(_crew uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_crew_member(_crew, auth.uid()) then
    raise exception 'Join this crew to view its battles';
  end if;
  return;
end;
$$;
grant execute on function public.ensure_weekly_crew_battles(uuid) to authenticated;

-- Prevent the scheduled generator from creating new automatic pairings.
create or replace function public.repunit_generate_weekly_crew_battles()
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  return 0;
end;
$$;
revoke all on function public.repunit_generate_weekly_crew_battles() from public, anon, authenticated;
grant execute on function public.repunit_generate_weekly_crew_battles() to service_role;

-- Remove the existing weekly pairing cron job if pg_cron is installed.
do $$
declare
  scheduled_job record;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    for scheduled_job in
      select jobid from cron.job where jobname = 'repunit-weekly-crew-battles'
    loop
      perform cron.unschedule(scheduled_job.jobid);
    end loop;
  end if;
exception
  when undefined_table or undefined_function or insufficient_privilege then
    raise notice 'No weekly Crew Battle cron job needed to be removed.';
end;
$$;

commit;
notify pgrst, 'reload schema';
