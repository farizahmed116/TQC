-- TQC 2.2: class fees, concessions and the two-day attendance rule. Run once in the Supabase SQL Editor (safe to run again).
begin;
create table if not exists public.class_fees (
  class_id bigint primary key references public.classes(id),
  admission_fee numeric(12,2) not null default 0 check (admission_fee >= 0),
  tuition_fee numeric(12,2) not null default 0 check (tuition_fee >= 0)
);
create table if not exists public.student_fees (
  student_id bigint primary key references public.students(id),
  admission text not null default 'full' check (admission in ('full','half','free','custom')),
  admission_custom numeric(12,2) not null default 0 check (admission_custom >= 0),
  tuition text not null default 'full' check (tuition in ('full','half','free','custom')),
  tuition_custom numeric(12,2) not null default 0 check (tuition_custom >= 0)
);
-- Only the Head Admin sets fees; the Accountant reads them; teachers see nothing.
do $$ declare t text; begin
  foreach t in array array['class_fees','student_fees'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists fees_read on public.%I', t);
    execute format('create policy fees_read on public.%I for select to authenticated using (my_role() in (''head'',''accountant''))', t);
    execute format('drop policy if exists fees_add on public.%I', t);
    execute format('create policy fees_add on public.%I for insert to authenticated with check (my_role() = ''head'')', t);
    execute format('drop policy if exists fees_edit on public.%I', t);
    execute format('create policy fees_edit on public.%I for update to authenticated using (my_role() = ''head'') with check (my_role() = ''head'')', t);
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update on public.%I for each row execute function public.log_change()', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Attendance: the Head Admin any day; a teacher only today and yesterday, Pakistan time.
create or replace function public.school_today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Karachi')::date $$;
drop policy if exists attendance_add on public.attendance;
create policy attendance_add on public.attendance for insert to authenticated
  with check ((my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id) and date between school_today() - 1 and school_today()))
    and exists (select 1 from students s where s.id = student_id and s.class_id = attendance.class_id));
drop policy if exists attendance_edit on public.attendance;
create policy attendance_edit on public.attendance for update to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id) and date between school_today() - 1 and school_today()))
  with check (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id) and date between school_today() - 1 and school_today()));
commit;
