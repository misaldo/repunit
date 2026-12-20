begin;

do $$
declare
  target_table text;
  existing_constraint record;
begin
  foreach target_table in array array['challenges', 'crew_battles'] loop
    if to_regclass('public.' || target_table) is null then
      continue;
    end if;

    for existing_constraint in
      select constraint_row.conname
      from pg_constraint constraint_row
      join pg_attribute column_row
        on column_row.attrelid = constraint_row.conrelid
       and column_row.attnum = any(constraint_row.conkey)
      where constraint_row.conrelid = to_regclass('public.' || target_table)
        and constraint_row.contype = 'f'
        and constraint_row.confrelid = 'public.profiles'::regclass
        and column_row.attname = 'created_by'
        and array_length(constraint_row.conkey, 1) = 1
    loop
      execute format('alter table public.%I drop constraint %I', target_table, existing_constraint.conname);
    end loop;

    execute format('alter table public.%I alter column created_by drop not null', target_table);
    execute format(
      'alter table public.%I add constraint %I foreign key (created_by) references public.profiles(id) on delete set null',
      target_table, target_table || '_created_by_profile_fkey'
    );
  end loop;
end;
$$;

create or replace function public.account_deletion_ready()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select count(distinct relation.relname) = 2
  from pg_constraint constraint_row
  join pg_class relation on relation.oid = constraint_row.conrelid
  join pg_namespace namespace on namespace.oid = relation.relnamespace
  join pg_attribute column_row on column_row.attrelid = relation.oid
    and column_row.attnum = any(constraint_row.conkey)
  where namespace.nspname = 'public'
    and relation.relname in ('challenges', 'crew_battles')
    and constraint_row.contype = 'f'
    and constraint_row.confrelid = 'public.profiles'::regclass
    and constraint_row.confdeltype = 'n'
    and column_row.attname = 'created_by'
    and not column_row.attnotnull;
$$;

revoke all on function public.account_deletion_ready() from public, anon, authenticated;
grant execute on function public.account_deletion_ready() to service_role;

commit;

notify pgrst, 'reload schema';
