-- TQC 2.1: student status (cancelled, left and so on). Run once in the Supabase SQL Editor (safe to run again).
begin;
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'students' and column_name = 'status') then
    alter table public.students add column status text not null default 'active';
    alter table public.students add column status_date date;
    alter table public.students add column status_reason text not null default '';
    update public.students set status = 'left', status_reason = '-' where not active;
  end if;
end $$;
alter table public.students drop constraint if exists students_status_check;
alter table public.students add constraint students_status_check
  check (status in ('active','cancelled','left','expelled','suspended','transferred','graduated'));

-- A reason is required, and 'active' always follows the status.
create or replace function public.student_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status and new.status <> 'active' and btrim(new.status_reason) = '' then
      raise exception 'a reason is required';
    end if;
  end if;
  new.active := new.status = 'active';
  return new;
end $$;
drop trigger if exists student_status on public.students;
create trigger student_status before insert or update on public.students for each row execute function public.student_status();

-- No new attendance, marks or fees for a student who is not active.
create or replace function public.require_active_student() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from students where id = new.student_id and not active) then
    raise exception 'student is not active';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['attendance','test_marks','fee_invoices'] loop
    execute format('drop trigger if exists active_only on public.%I', t);
    execute format('create trigger active_only before insert on public.%I for each row execute function public.require_active_student()', t);
  end loop;
end $$;
commit;
