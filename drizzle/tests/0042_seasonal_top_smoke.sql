-- Smoke checks for REPUNIT seasonal TOP migration 0042.
-- Run after applying 0042 to a disposable or staging database.

begin;

do $$
begin
  if to_regprocedure('public.get_season_top_lifters(text,date,date,integer,jsonb)') is null then
    raise exception 'Missing get_season_top_lifters';
  end if;
  if to_regprocedure('public.get_season_top_crews(text,date,date,integer)') is null then
    raise exception 'Missing get_season_top_crews';
  end if;
  if to_regprocedure('public.get_my_season_rank(text,date,date)') is null then
    raise exception 'Missing get_my_season_rank';
  end if;
  if to_regprocedure('public.finalize_repunit_previous_season()') is null then
    raise exception 'Missing finalize_repunit_previous_season';
  end if;
  if to_regclass('public.repunit_season_awards') is null then
    raise exception 'Missing repunit_season_awards';
  end if;

  begin
    perform 1
    from public.get_season_top_lifters(
      'total',
      date '2026-02-01',
      date '2026-05-01',
      1,
      null
    );
    raise exception 'Invalid non-quarter season range was accepted';
  exception
    when others then
      if sqlerrm = 'Invalid non-quarter season range was accepted' then
        raise;
      end if;
      if sqlerrm not like 'Season dates must describe one UTC calendar quarter' then
        raise;
      end if;
  end;
end;
$$;

rollback;
