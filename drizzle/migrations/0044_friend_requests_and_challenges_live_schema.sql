-- REPUNIT 0044: repair the live friend-request and lifting-challenge schema.
-- This is an adapted forward migration for the canonical live database.
-- It intentionally does not alter SPLIT visibility (private/public) or the AI verifier.

begin;

-- The live challenge table predates the source-lift and response timestamps.
alter table public.lifter_challenges
  add column if not exists source_lift_id uuid references public.lifts(id) on delete set null,
  add column if not exists accepted_at timestamptz,
  add column if not exists completed_at timestamptz;

create index if not exists lifter_challenges_inbox_idx
  on public.lifter_challenges(challenged_id, status, created_at desc);
create index if not exists lifter_challenges_outbox_idx
  on public.lifter_challenges(challenger_id, status, created_at desc);
create index if not exists lifter_challenges_source_lift_idx
  on public.lifter_challenges(source_lift_id) where source_lift_id is not null;

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friend_requests_not_self check (requester_id <> recipient_id),
  constraint friend_requests_pair_unique unique (requester_id, recipient_id)
);

create index if not exists friend_requests_recipient_status_idx
  on public.friend_requests(recipient_id, status, created_at desc);
create index if not exists friend_requests_requester_status_idx
  on public.friend_requests(requester_id, status, created_at desc);

alter table public.friend_requests enable row level security;
revoke all on public.friend_requests from anon, authenticated;
grant select on public.friend_requests to authenticated;
drop policy if exists "participants read friend requests" on public.friend_requests;
create policy "participants read friend requests"
on public.friend_requests for select to authenticated
using (requester_id = auth.uid() or recipient_id = auth.uid());

-- Friendship checks are only available for pairs that include the signed-in user.
create or replace function public.are_friends(_left uuid, _right uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and auth.uid() in (_left, _right)
    and exists (
      select 1
      from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.requester_id = _left and fr.recipient_id = _right)
          or (fr.requester_id = _right and fr.recipient_id = _left)
        )
    );
$$;
revoke all on function public.are_friends(uuid,uuid) from public, anon;
grant execute on function public.are_friends(uuid,uuid) to authenticated;

create or replace function public.friendship_status(_other uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null or _other is null or me = _other then
    return jsonb_build_object('is_friend', false, 'outgoing_request_id', null, 'incoming_request_id', null);
  end if;
  return jsonb_build_object(
    'is_friend', public.are_friends(me, _other),
    'outgoing_request_id', (
      select id from public.friend_requests
      where requester_id = me and recipient_id = _other and status = 'pending'
      limit 1
    ),
    'incoming_request_id', (
      select id from public.friend_requests
      where requester_id = _other and recipient_id = me and status = 'pending'
      limit 1
    )
  );
end;
$$;
revoke all on function public.friendship_status(uuid) from public, anon;
grant execute on function public.friendship_status(uuid) to authenticated;

create or replace function public.send_friend_request(_recipient uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  request_id uuid;
  existing_status text;
  actor_name text;
begin
  if me is null then raise exception 'Sign in to add a friend'; end if;
  if _recipient is null or _recipient = me then raise exception 'Choose another lifter'; end if;
  if not exists (select 1 from public.profiles where id = _recipient) then raise exception 'Lifter not found'; end if;
  if public.are_friends(me, _recipient) then raise exception 'You are already friends'; end if;

  if exists (
    select 1 from public.friend_requests
    where requester_id = _recipient and recipient_id = me and status = 'pending'
  ) then
    raise exception 'This lifter has already sent you a request. Accept it from your requests.';
  end if;

  select id, status into request_id, existing_status
  from public.friend_requests
  where requester_id = me and recipient_id = _recipient;

  if existing_status = 'pending' then return request_id; end if;
  if request_id is null then
    insert into public.friend_requests(requester_id, recipient_id)
    values (me, _recipient)
    returning id into request_id;
  else
    update public.friend_requests
      set status = 'pending', created_at = now(), responded_at = null
      where id = request_id;
  end if;

  select coalesce(display_name, username, 'A lifter') into actor_name
  from public.profiles where id = me;
  insert into public.notifications(user_id, actor_id, kind, title, body, href)
  values (_recipient, me, 'system', 'Friend request',
          coalesce(actor_name, 'A lifter') || ' sent you a friend request.',
          '/people?tab=requests');
  return request_id;
end;
$$;
revoke all on function public.send_friend_request(uuid) from public, anon;
grant execute on function public.send_friend_request(uuid) to authenticated;

create or replace function public.respond_friend_request(_request uuid, _accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  sender uuid;
  actor_name text;
begin
  if auth.uid() is null then raise exception 'Sign in to respond'; end if;
  update public.friend_requests
    set status = case when _accept then 'accepted' else 'declined' end,
        responded_at = now()
    where id = _request
      and recipient_id = auth.uid()
      and status = 'pending'
    returning requester_id into sender;
  if sender is null then raise exception 'This friend request is no longer waiting'; end if;

  if _accept then
    select coalesce(display_name, username, 'A lifter') into actor_name
    from public.profiles where id = auth.uid();
    insert into public.notifications(user_id, actor_id, kind, title, body, href)
    values (sender, auth.uid(), 'system', 'Friend request accepted',
            coalesce(actor_name, 'A lifter') || ' accepted your friend request.',
            '/u/' || (select username from public.profiles where id = auth.uid()));
  end if;
end;
$$;
revoke all on function public.respond_friend_request(uuid,boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid,boolean) to authenticated;

create or replace function public.remove_friend(_other uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to manage friends'; end if;
  delete from public.friend_requests
  where status = 'accepted'
    and (
      (requester_id = auth.uid() and recipient_id = _other)
      or (requester_id = _other and recipient_id = auth.uid())
    );
end;
$$;
revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

-- Only accepted friends can create one-to-one challenges.
drop policy if exists "users create challenges" on public.lifter_challenges;
drop policy if exists "friends create challenges" on public.lifter_challenges;
create policy "friends create challenges"
on public.lifter_challenges for insert to authenticated
with check (
  challenger_id = auth.uid()
  and public.are_friends(challenger_id, challenged_id)
);

-- Only the challenged lifter may accept or ignore an incoming challenge.
drop policy if exists "challenged user responds" on public.lifter_challenges;
create policy "challenged user responds"
on public.lifter_challenges for update to authenticated
using (challenged_id = auth.uid())
with check (challenged_id = auth.uid());

create or replace function public.notify_lifter_challenge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare actor_name text;
begin
  select coalesce(display_name, username, 'A lifter') into actor_name
  from public.profiles where id = new.challenger_id;
  insert into public.notifications(user_id, actor_id, kind, title, body, href)
  values (
    new.challenged_id, new.challenger_id, 'challenge', 'You got called out',
    coalesce(actor_name, 'A lifter') || ' challenged you to ' || new.target_weight_kg::text || ' kg. Can you beat it?',
    '/challenges'
  );
  return new;
end;
$$;

create or replace function public.create_friend_lift_callouts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'VERIFIED'
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and new.weight_kg < 600 then
    insert into public.lifter_challenges(
      challenger_id, challenged_id, exercise, target_weight_kg, source_lift_id, due_at
    )
    select new.user_id,
      case when fr.requester_id = new.user_id then fr.recipient_id else fr.requester_id end,
      new.exercise, least(new.weight_kg + 2.5, 600), new.id, now() + interval '7 days'
    from public.friend_requests fr
    where fr.status = 'accepted'
      and (fr.requester_id = new.user_id or fr.recipient_id = new.user_id);
  end if;
  return new;
end;
$$;

create or replace function public.resolve_lifter_challenges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'VERIFIED'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    update public.lifter_challenges c
    set status = 'completed', winner_id = new.user_id, completed_at = now()
    where c.status = 'accepted'
      and c.exercise = new.exercise
      and c.due_at >= now()
      and new.lifted_on >= c.created_at::date
      and (
        (c.challenged_id = new.user_id and new.weight_kg >= c.target_weight_kg)
        or
        (c.challenger_id = new.user_id and new.weight_kg >= c.target_weight_kg + 2.5)
      );
  end if;
  return new;
end;
$$;

create or replace function public.expire_lifter_challenges()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare affected integer;
begin
  if auth.uid() is null then raise exception 'Sign in to refresh challenges'; end if;
  update public.lifter_challenges
  set status = 'failed', winner_id = challenger_id, completed_at = now()
  where status = 'accepted' and due_at < now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.expire_lifter_challenges() from public, anon;
grant execute on function public.expire_lifter_challenges() to authenticated;

drop trigger if exists lifter_challenge_notification on public.lifter_challenges;
create trigger lifter_challenge_notification
after insert on public.lifter_challenges
for each row execute function public.notify_lifter_challenge();

drop trigger if exists lifts_create_friend_callouts on public.lifts;
create trigger lifts_create_friend_callouts
after insert or update of status on public.lifts
for each row execute function public.create_friend_lift_callouts();

drop trigger if exists lifts_resolve_lifter_challenges on public.lifts;
create trigger lifts_resolve_lifter_challenges
after insert or update of status on public.lifts
for each row execute function public.resolve_lifter_challenges();

notify pgrst, 'reload schema';
commit;
