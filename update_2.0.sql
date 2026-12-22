-- TQC 2.0: test marks and deleting users. Run once in the Supabase SQL Editor (safe to run again).
begin;

-- Deleting a user also removes their class assignments.
alter table public.assignments drop constraint if exists assignments_teacher_email_fkey;
alter table public.assignments add constraint assignments_teacher_email_fkey
  foreign key (teacher_email) references public.allowed_users(email) on delete cascade;
grant delete on public.allowed_users to authenticated;
drop policy if exists users_remove on public.allowed_users;
create policy users_remove on public.allowed_users for delete to authenticated
  using (my_role() = 'head' and email <> my_email());

create table if not exists public.test_marks (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id),
  class_id bigint not null references public.classes(id),
  subject_id bigint not null references public.subjects(id),
  title text not null check (btrim(title) <> ''),
  date date not null default current_date,
  total numeric(7,2) not null check (total > 0),
  obtained numeric(7,2) not null check (obtained >= 0),
  marked_by text,
  marked_at timestamptz not null default now(),
  check (obtained <= total),
  unique (student_id, subject_id, title, date)
);
-- A teacher's own subject, or any subject of a class assigned to them as a whole.
create or replace function public.teaches_subject(s bigint, c bigint) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from assignments where teacher_email = my_email() and class_id = c and (subject_id = s or subject_id is null)) $$;

drop trigger if exists stamp on public.test_marks;
create trigger stamp before insert or update on public.test_marks for each row execute function public.stamp_attendance();
drop trigger if exists log_change on public.test_marks;
create trigger log_change after update on public.test_marks for each row
  when (old.obtained is distinct from new.obtained or old.total is distinct from new.total) execute function public.log_change();
drop trigger if exists log_removal on public.test_marks;
create trigger log_removal after delete on public.test_marks for each row execute function public.log_change();

alter table public.test_marks enable row level security;
revoke all on public.test_marks from anon, authenticated;
grant select, insert, update, delete on public.test_marks to authenticated;
drop policy if exists marks_read on public.test_marks;
create policy marks_read on public.test_marks for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches_subject(subject_id, class_id)));
drop policy if exists marks_add on public.test_marks;
create policy marks_add on public.test_marks for insert to authenticated
  with check ((my_role() = 'head' or (my_role() = 'teacher' and teaches_subject(subject_id, class_id)))
    and exists (select 1 from students s where s.id = student_id and s.class_id = test_marks.class_id)
    and exists (select 1 from subjects j where j.id = subject_id and j.class_id = test_marks.class_id));
drop policy if exists marks_edit on public.test_marks;
create policy marks_edit on public.test_marks for update to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches_subject(subject_id, class_id)))
  with check ((my_role() = 'head' or (my_role() = 'teacher' and teaches_subject(subject_id, class_id)))
    and exists (select 1 from students s where s.id = student_id and s.class_id = test_marks.class_id)
    and exists (select 1 from subjects j where j.id = subject_id and j.class_id = test_marks.class_id));
drop policy if exists marks_remove on public.test_marks;
create policy marks_remove on public.test_marks for delete to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches_subject(subject_id, class_id)));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'test_marks') then
    alter publication supabase_realtime add table public.test_marks;
  end if;
end $$;
commit;
