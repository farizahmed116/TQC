-- Version 4.5: the Head Admin can mark staff leave, fix a missed check-in and set school holidays.
-- For both schools; run in each school's own project, after update_4.4.sql. Safe to run again.
begin;

alter table public.staff_attendance add column if not exists status text not null default '';
alter table public.staff_attendance add column if not exists reason text not null default '';
alter table public.staff_attendance add column if not exists set_by text not null default '';
alter table public.staff_attendance alter column check_in drop not null;
alter table public.staff_attendance drop constraint if exists staff_status;
alter table public.staff_attendance add constraint staff_status check (status in ('','present','leave','absent'));

-- The Head Admin changes the status, never the recorded times; every change carries their name.
create or replace function public.staff_stamp() returns trigger language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if auth.jwt() ->> 'email' is null then return new; end if;  -- SQL Editor
  if my_role() = 'head' then
    if tg_op = 'INSERT' then
      if new.date > today then raise exception 'not a future day'; end if;
      new.check_in := null; new.check_out := null;
    else
      new.email := old.email; new.date := old.date; new.check_in := old.check_in; new.check_out := old.check_out;
    end if;
    new.set_by := my_email();
  elsif tg_op = 'INSERT' then
    new.email := my_email(); new.date := today; new.check_in := now(); new.check_out := null;
    new.status := ''; new.reason := ''; new.set_by := '';
  else
    if old.check_out is not null or old.date <> today or old.status <> '' then
      raise exception 'this day is closed';
    end if;
    new.email := old.email; new.date := old.date;
    new.status := old.status; new.reason := old.reason; new.set_by := old.set_by;
    if old.check_in is null then  -- the Head Admin's mark was taken back: this is the check-in
      new.check_in := now(); new.check_out := null;
    else
      new.check_in := old.check_in; new.check_out := now();
    end if;
  end if;
  return new;
end $$;

drop policy if exists staff_head_add on public.staff_attendance;
create policy staff_head_add on public.staff_attendance for insert to authenticated
  with check (public.my_role() = 'head' and exists (select 1 from public.allowed_users u
    where u.email = staff_attendance.email and u.role in ('teacher','accountant','admission_officer')));
drop policy if exists staff_head_edit on public.staff_attendance;
create policy staff_head_edit on public.staff_attendance for update to authenticated
  using (public.my_role() = 'head') with check (public.my_role() = 'head');

create table if not exists public.staff_holidays (
  date date primary key,
  title text not null check (btrim(title) <> ''),
  set_by text not null default ''
);
alter table public.staff_holidays enable row level security;
revoke all on public.staff_holidays from anon, authenticated;
grant select, insert, delete on public.staff_holidays to authenticated;
drop policy if exists holidays_read on public.staff_holidays;
create policy holidays_read on public.staff_holidays for select to authenticated using (public.my_role() is not null);
drop policy if exists holidays_add on public.staff_holidays;
create policy holidays_add on public.staff_holidays for insert to authenticated with check (public.my_role() = 'head');
drop policy if exists holidays_remove on public.staff_holidays;
create policy holidays_remove on public.staff_holidays for delete to authenticated using (public.my_role() = 'head');
drop policy if exists owner_no_read on public.staff_holidays;
create policy owner_no_read on public.staff_holidays as restrictive for select to authenticated using (not public.is_owner());
drop policy if exists owner_no_insert on public.staff_holidays;
create policy owner_no_insert on public.staff_holidays as restrictive for insert to authenticated with check (not public.is_owner());
drop policy if exists owner_no_delete on public.staff_holidays;
create policy owner_no_delete on public.staff_holidays as restrictive for delete to authenticated using (not public.is_owner());

commit;
