-- REPUNIT 0058: allow all Crew members to edit only the shared Crew identity.
-- Replace the temporary SECURITY DEFINER RPC with ordinary RLS-protected updates.
drop function if exists public.update_crew_identity(uuid, text, text);

revoke update (description) on public.crews from authenticated;
grant update (name, logo_url) on public.crews to authenticated;

drop policy if exists "crew members update identity" on public.crews;
create policy "crew members update identity"
on public.crews
for update
to authenticated
using (
  exists (
    select 1
    from public.crew_members cm
    where cm.crew_id = crews.id
      and cm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.crew_members cm
    where cm.crew_id = crews.id
      and cm.user_id = (select auth.uid())
  )
);
