-- REPUNIT 0057: let every Crew member update the shared Crew identity.
-- Keep the permission narrow: members can change only the display name and logo.
create or replace function public.update_crew_identity(
  _crew uuid,
  _name text,
  _logo_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to update this Crew';
  end if;

  if not exists (
    select 1
    from public.crew_members
    where crew_id = _crew and user_id = auth.uid()
  ) then
    raise exception 'Only Crew members can update the Crew name and photo';
  end if;

  if _name is null or char_length(btrim(_name)) < 2 or char_length(btrim(_name)) > 40 then
    raise exception 'Crew name must be between 2 and 40 characters';
  end if;

  if _logo_url is not null and char_length(_logo_url) > 2048 then
    raise exception 'Crew photo URL is too long';
  end if;

  update public.crews
  set name = btrim(_name),
      logo_url = _logo_url,
      updated_at = now()
  where id = _crew;
end;
$$;

revoke all on function public.update_crew_identity(uuid, text, text) from public;
grant execute on function public.update_crew_identity(uuid, text, text) to authenticated;
