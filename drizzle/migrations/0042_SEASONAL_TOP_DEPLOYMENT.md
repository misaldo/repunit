# REPUNIT seasonal TOP migration 0042

## Season rules

- Four seasons per UTC calendar year: Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec.
- Season end dates are exclusive in SQL.
- Only `VERIFIED` lifts count.
- A lifter's Total requires a best Bench, Squat, and Deadlift inside the same season.
- Crew Total is the combined Total of its five strongest eligible members.
- At each quarter boundary, the previous season's top Total lifter and top eligible public Crew are written to `repunit_season_awards` as champion award records.

## Deployment

1. Take and verify a Supabase backup.
2. Apply `0042_seasonal_top.sql` after the existing TOP migration 0041 in staging.
3. Run `drizzle/tests/0042_seasonal_top_smoke.sql`.
4. Confirm the three seasonal RPCs and `repunit_season_awards` exist.
5. If `pg_cron` is enabled, verify the `repunit-season-awards-quarterly` job is scheduled for 00:15 UTC on Jan 1, Apr 1, Jul 1, and Oct 1.
6. If `pg_cron` is unavailable, schedule `public.finalize_repunit_previous_season()` through the approved Supabase scheduler at those UTC quarter boundaries.

The migration does not apply itself to the live project. Do not run it against production before staging checks and a verified backup.
