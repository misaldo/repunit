begin;

alter table public.repunit_events
  alter column created_by drop not null,
  drop constraint repunit_events_created_by_fkey,
  add constraint repunit_events_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

commit;
