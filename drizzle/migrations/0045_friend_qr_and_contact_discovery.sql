-- REPUNIT 0045: secure friend QR invites and private contact matching.
-- New forward-only migration. Existing migrations are not modified.

begin;

create table if not exists public.friend_qr_invites (
  token uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists friend_qr_invites_owner_idx
  on public.friend_qr_invites(owner_id, expires_at desc);

alter table public.friend_qr_invites enable row level security;
revoke all on public.friend_qr_invites from anon, authenticated;

create or replace function public.create_friend_qr_invite()
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  invite_token uuid;
begin
  if me is null then raise exception 'Sign in to create a friend invite'; end if;
  delete from public.friend_qr_invites where owner_id = me and expires_at < now();
  insert into public.friend_qr_invites(owner_id)
  values (me)
  returning token into invite_token;
  return invite_token;
end;
$$;
revoke all on function public.create_friend_qr_invite() from public, anon;
grant execute on function public.create_friend_qr_invite() to authenticated;

create or replace function public.accept_friend_qr_invite(_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me uuid := auth.uid();
  owner uuid;
  request_id uuid;
begin
  if me is null then raise exception 'Sign in to add this friend'; end if;
  select owner_id into owner
  from public.friend_qr_invites
  where token = _token and expires_at > now();
  if owner is null then raise exception 'This friend QR code has expired'; end if;
  if owner = me then raise exception 'This is your own QR code'; end if;
  if public.are_friends(me, owner) then
    return jsonb_build_object('friend_id', owner, 'already_friends', true);
  end if;

  select id into request_id
  from public.friend_requests
  where (requester_id = owner and recipient_id = me)
     or (requester_id = me and recipient_id = owner)
  limit 1;

  if request_id is null then
    insert into public.friend_requests(requester_id, recipient_id, status, responded_at)
    values (owner, me, 'accepted', now())
    returning id into request_id;
  else
    update public.friend_requests
    set status = 'accepted', responded_at = now()
    where id = request_id;
  end if;

  insert into public.notifications(user_id, actor_id, kind, title, body, href)
  values
    (owner, me, 'system', 'New REPUNIT friend', 'You are now friends with a lifter who scanned your QR code.', '/people'),
    (me, owner, 'system', 'Friend added', 'You are now friends on REPUNIT.', '/people');

  return jsonb_build_object('friend_id', owner, 'request_id', request_id);
end;
$$;
revoke all on function public.accept_friend_qr_invite(uuid) from public, anon;
grant execute on function public.accept_friend_qr_invite(uuid) to authenticated;

-- Match selected contacts against verified phone numbers in Supabase Auth.
-- Phone numbers are compared transiently and are never stored or returned.
create or replace function public.match_repunit_contacts(_phones text[])
returns table(id uuid, username text, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = public, auth
as $$
  with input_numbers as (
    select distinct regexp_replace(value, '[^0-9]', '', 'g') as phone
    from unnest(coalesce(_phones, array[]::text[])) as contacts(value)
    where value is not null and length(regexp_replace(value, '[^0-9]', '', 'g')) >= 7
  )
  select p.id, p.username, p.display_name, p.avatar_url
  from auth.users u
  join public.profiles p on p.id = u.id
  join input_numbers n
    on regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') = n.phone
  where u.phone_confirmed_at is not null
    and p.id <> auth.uid()
  order by p.username
  limit 100;
$$;
revoke all on function public.match_repunit_contacts(text[]) from public, anon;
grant execute on function public.match_repunit_contacts(text[]) to authenticated;

commit;
notify pgrst, 'reload schema';
