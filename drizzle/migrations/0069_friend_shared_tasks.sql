-- REPUNIT 0069: shared task lists for accepted friend pairs.
create table if not exists public.friend_tasks (
  id uuid primary key default gen_random_uuid(),
  user_a_id uuid not null references public.profiles(id) on delete cascade,
  user_b_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  is_done boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_tasks_distinct_users check (user_a_id <> user_b_id),
  constraint friend_tasks_canonical_pair check (user_a_id < user_b_id),
  constraint friend_tasks_creator_is_member check (created_by = user_a_id or created_by = user_b_id)
);

create index if not exists friend_tasks_pair_created_idx
  on public.friend_tasks (user_a_id, user_b_id, created_at, id);

alter table public.friend_tasks enable row level security;
revoke all on public.friend_tasks from anon, public;
grant select, insert, update, delete on public.friend_tasks to authenticated;

drop policy if exists "friends read shared tasks" on public.friend_tasks;
create policy "friends read shared tasks"
on public.friend_tasks for select to authenticated
using (
  (auth.uid() = user_a_id or auth.uid() = user_b_id)
  and public.are_friends(user_a_id, user_b_id)
);

drop policy if exists "friends create shared tasks" on public.friend_tasks;
create policy "friends create shared tasks"
on public.friend_tasks for insert to authenticated
with check (
  created_by = auth.uid()
  and (auth.uid() = user_a_id or auth.uid() = user_b_id)
  and public.are_friends(user_a_id, user_b_id)
);

drop policy if exists "friends update shared tasks" on public.friend_tasks;
create policy "friends update shared tasks"
on public.friend_tasks for update to authenticated
using (
  (auth.uid() = user_a_id or auth.uid() = user_b_id)
  and public.are_friends(user_a_id, user_b_id)
)
with check (
  (auth.uid() = user_a_id or auth.uid() = user_b_id)
  and public.are_friends(user_a_id, user_b_id)
);

drop policy if exists "friends delete shared tasks" on public.friend_tasks;
create policy "friends delete shared tasks"
on public.friend_tasks for delete to authenticated
using (
  (auth.uid() = user_a_id or auth.uid() = user_b_id)
  and public.are_friends(user_a_id, user_b_id)
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'friend_tasks'
  ) then
    alter publication supabase_realtime add table public.friend_tasks;
  end if;
end $$;

notify pgrst, 'reload schema';
