-- REPUNIT 0059: ensure Crew members can update only the identity columns.
-- A previous table-level UPDATE grant would otherwise override column restrictions.
revoke update on public.crews from authenticated;
revoke update (description) on public.crews from authenticated;
grant update (name, logo_url) on public.crews to authenticated;
