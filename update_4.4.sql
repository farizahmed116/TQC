-- Version 4.4: staff attendance (check in / check out) for teachers, accountant and admission officer.
-- For both schools; run in each school's own project, after update_4.3.sql. Safe to run again.
begin;

create table if not exists public.staff_attendance (
  id bigint generated always as identity primary key,
  email text not null default '',
  date date not null default ((now() at time zone 'Asia/Karachi')::date),
  check_in timestamptz not null default now(),
  check_out timestamptz,
  unique (email, date)
);

-- The database writes the name, the day and both times; the phone's clock is never used.
create or replace function public.staff_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is null then return new; end if;  -- SQL Editor
  if tg_op = 'INSERT' then
    new.email := my_email();
    new.date := (now() at time zone 'Asia/Karachi')::date;
    new.check_in := now();
    new.check_out := null;
  else
    if old.check_out is not null or old.date <> (now() at time zone 'Asia/Karachi')::date then
      raise exception 'this day is closed';
    end if;
    new.email := old.email; new.date := old.date; new.check_in := old.check_in;
    new.check_out := now();
  end if;
  return new;
end $$;
drop trigger if exists staff_stamp on public.staff_attendance;
create trigger staff_stamp before insert or update on public.staff_attendance for each row execute function public.staff_stamp();

alter table public.staff_attendance enable row level security;
revoke all on public.staff_attendance from anon, authenticated;
grant select, insert, update on public.staff_attendance to authenticated;

drop policy if exists staff_read on public.staff_attendance;
create policy staff_read on public.staff_attendance for select to authenticated
  using (public.my_role() = 'head' or (public.my_role() is not null and email = public.my_email()));
drop policy if exists staff_in on public.staff_attendance;
create policy staff_in on public.staff_attendance for insert to authenticated
  with check (public.my_role() in ('teacher','accountant','admission_officer') and email = public.my_email());
drop policy if exists staff_out on public.staff_attendance;
create policy staff_out on public.staff_attendance for update to authenticated
  using (public.my_role() in ('teacher','accountant','admission_officer') and email = public.my_email())
  with check (email = public.my_email());

-- The developer account sees and writes nothing here.
drop policy if exists owner_no_read on public.staff_attendance;
create policy owner_no_read on public.staff_attendance as restrictive for select to authenticated using (not public.is_owner());
drop policy if exists owner_no_insert on public.staff_attendance;
create policy owner_no_insert on public.staff_attendance as restrictive for insert to authenticated with check (not public.is_owner());
drop policy if exists owner_no_update on public.staff_attendance;
create policy owner_no_update on public.staff_attendance as restrictive for update to authenticated using (not public.is_owner());

-- So the Head Admin's screen updates by itself.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'staff_attendance') then
    alter publication supabase_realtime add table public.staff_attendance;
  end if;
end $$;

commit;
