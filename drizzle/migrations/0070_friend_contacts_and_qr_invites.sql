-- REPUNIT 0070: private phone-contact matching and one-time friend QR invites.
-- Contact phone numbers are only compared inside this SECURITY DEFINER RPC.
-- QR invite secrets are stored as SHA-256 hashes and can be redeemed once.

begin;

create table if not exists public.friend_qr_invites (
  token_hash text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz,
  constraint friend_qr_invites_expiry check (expires_at > created_at)
);

create index if not exists friend_qr_invites_owner_active_idx
  on public.friend_qr_invites(owner_id, expires_at desc)
  where redeemed_at is null;

alter table public.friend_qr_invites enable row level security;
revoke all on public.friend_qr_invites from public, anon, authenticated;

create table if not exists public.friend_contact_match_usage (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_start date not null default current_date,
  request_count integer not null default 0 check (request_count between 0 and 5),
  updated_at timestamptz not null default now()
);

alter table public.friend_contact_match_usage enable row level security;
revoke all on public.friend_contact_match_usage from public, anon, authenticated;

create or replace function public.create_friend_qr_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  raw_token text;
begin
  if me is null then raise exception 'Sign in to create a friend invite'; end if;

  -- Keep only one active invite per account.
  update public.friend_qr_invites
    set expires_at = now()
    where owner_id = me and redeemed_at is null and expires_at > now();

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.friend_qr_invites(token_hash, owner_id, expires_at)
  values (
    encode(extensions.digest(convert_to(raw_token, 'UTF8'), 'sha256'), 'hex'),
    me,
    now() + interval '24 hours'
  );

  return raw_token;
end;
$$;
revoke all on function public.create_friend_qr_invite() from public, anon;
grant execute on function public.create_friend_qr_invite() to authenticated;

create or replace function public.accept_friend_qr_invite(_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite_owner uuid;
  token_digest text;
begin
  if me is null then raise exception 'Sign in to connect with a friend'; end if;
  if _token is null or length(_token) < 32 or length(_token) > 128 then
    raise exception 'This friend invite is invalid or expired';
  end if;

  token_digest := encode(extensions.digest(convert_to(_token, 'UTF8'), 'sha256'), 'hex');

  select owner_id into invite_owner
  from public.friend_qr_invites
  where token_hash = token_digest
    and expires_at > now()
    and redeemed_at is null
  for update;

  if invite_owner is null then
    raise exception 'This friend invite is invalid, expired or already used';
  end if;
  if invite_owner = me then raise exception 'You cannot add yourself as a friend'; end if;

  update public.friend_qr_invites
    set redeemed_by = me, redeemed_at = now()
    where token_hash = token_digest;

  if public.are_friends(invite_owner, me) then return; end if;

  -- A QR scan is explicit mutual consent, so it accepts an existing request
  -- in either direction instead of creating a second relationship row.
  delete from public.friend_requests
  where requester_id = me and recipient_id = invite_owner and status <> 'accepted';

  insert into public.friend_requests(requester_id, recipient_id, status, responded_at)
  values (invite_owner, me, 'accepted', now())
  on conflict (requester_id, recipient_id)
  do update set status = 'accepted', responded_at = now();
end;
$$;
revoke all on function public.accept_friend_qr_invite(text) from public, anon;
grant execute on function public.accept_friend_qr_invite(text) to authenticated;

create or replace function public.match_repunit_contacts(_phones text[])
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  daily_count integer;
begin
  if me is null then raise exception 'Sign in to match contacts'; end if;
  if coalesce(cardinality(_phones), 0) > 500 then
    raise exception 'Select no more than 500 contacts at a time';
  end if;

  insert into public.friend_contact_match_usage(user_id, window_start, request_count, updated_at)
  values (me, current_date, 1, now())
  on conflict (user_id) do update
    set window_start = case when public.friend_contact_match_usage.window_start < current_date then current_date else public.friend_contact_match_usage.window_start end,
        request_count = case when public.friend_contact_match_usage.window_start < current_date then 1 else public.friend_contact_match_usage.request_count + 1 end,
        updated_at = now()
  returning request_count into daily_count;

  if daily_count > 5 then raise exception 'Contact matching limit reached. Try again tomorrow.'; end if;

  return query
  with selected_numbers as (
    select distinct regexp_replace(value, '[^0-9]', '', 'g') as phone_digits
    from unnest(coalesce(_phones, array[]::text[])) as value
    where length(regexp_replace(value, '[^0-9]', '', 'g')) between 7 and 15
  )
  select p.id, p.username, p.display_name, p.avatar_url
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.id <> auth.uid()
    and u.phone_confirmed_at is not null
    and regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') in (
      select phone_digits from selected_numbers
    )
  order by coalesce(p.display_name, p.username), p.username
  limit 100;
end;
$$;
revoke all on function public.match_repunit_contacts(text[]) from public, anon;
grant execute on function public.match_repunit_contacts(text[]) to authenticated;

notify pgrst, 'reload schema';
commit;
