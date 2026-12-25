-- Version 4.0: Admission Officer role and teachers' test papers. For both schools; run in each school's own project.
-- Run once in the Supabase SQL Editor. Safe to run again.
begin;

alter table public.allowed_users drop constraint if exists allowed_users_role_check;
alter table public.allowed_users add constraint allowed_users_role_check
  check (role in ('head','accountant','teacher','admission_officer'));

-- The Admission Officer admits students and corrects their details; reads classes, subjects and marks.
-- No money, attendance, users or logs.
drop policy if exists officer_read on public.classes;
create policy officer_read on public.classes for select to authenticated using (public.my_role() = 'admission_officer');
drop policy if exists officer_read on public.subjects;
create policy officer_read on public.subjects for select to authenticated using (public.my_role() = 'admission_officer');
drop policy if exists officer_read on public.test_marks;
create policy officer_read on public.test_marks for select to authenticated using (public.my_role() = 'admission_officer');
drop policy if exists officer_read on public.students;
create policy officer_read on public.students for select to authenticated using (public.my_role() = 'admission_officer');
drop policy if exists officer_add on public.students;
create policy officer_add on public.students for insert to authenticated with check (public.my_role() = 'admission_officer');
drop policy if exists officer_edit on public.students;
create policy officer_edit on public.students for update to authenticated
  using (public.my_role() = 'admission_officer') with check (public.my_role() = 'admission_officer');
drop policy if exists officer_contacts on public.student_contacts;
create policy officer_contacts on public.student_contacts for all to authenticated
  using (public.my_role() = 'admission_officer') with check (public.my_role() = 'admission_officer');

-- Cancelling or changing an admission stays with the Head Admin.
create or replace function public.officer_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if my_role() = 'admission_officer' then
    if tg_op = 'INSERT' then
      if new.status <> 'active' then raise exception 'only the head can change the status'; end if;
    elsif new.status is distinct from old.status or new.status_date is distinct from old.status_date
       or new.status_reason is distinct from old.status_reason or new.student_no <> old.student_no then
      raise exception 'only the head can change the status';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists officer_guard on public.students;
create trigger officer_guard before insert or update on public.students for each row execute function public.officer_guard();

-- The officer never sees money, so the database raises the admission fee for their new students.
create or replace function public.officer_admission_fee() returns trigger language plpgsql security definer set search_path = public as $$
declare fee numeric;
begin
  if my_role() = 'admission_officer' then
    select admission_fee into fee from class_fees where class_id = new.class_id;
    if coalesce(fee, 0) > 0 then
      insert into fee_invoices (student_id, month, title, amount)
      values (new.id, date_trunc('month', now() at time zone 'Asia/Karachi')::date, 'admission', fee)
      on conflict (student_id, month, title) do nothing;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists officer_admission_fee on public.students;
create trigger officer_admission_fee after insert on public.students for each row execute function public.officer_admission_fee();

-- Test papers: a teacher keeps their own, for their own subjects, for seven days.
create table if not exists public.exam_papers (
  id bigint generated always as identity primary key,
  created_by text not null default '',
  class_id bigint not null references public.classes(id),
  subject_id bigint not null references public.subjects(id),
  title text not null check (btrim(title) <> ''),
  paper_time text not null default '',
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and pg_column_size(questions) < 200000),
  created_at timestamptz not null default now()
);
create or replace function public.paper_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    delete from exam_papers where created_at < now() - interval '7 days';
    new.created_by := my_email(); new.created_at := now();
  else
    new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists paper_stamp on public.exam_papers;
create trigger paper_stamp before insert or update on public.exam_papers for each row execute function public.paper_stamp();

alter table public.exam_papers enable row level security;
revoke all on public.exam_papers from anon, authenticated;
grant select, insert, update, delete on public.exam_papers to authenticated;
drop policy if exists papers_all on public.exam_papers;
create policy papers_all on public.exam_papers for all to authenticated
  using (created_at > now() - interval '7 days'
    and (public.my_role() = 'head' or (public.my_role() = 'teacher' and created_by = public.my_email() and public.teaches_subject(subject_id, class_id))))
  with check ((public.my_role() = 'head' or (public.my_role() = 'teacher' and created_by = public.my_email() and public.teaches_subject(subject_id, class_id)))
    and exists (select 1 from public.subjects j where j.id = subject_id and j.class_id = exam_papers.class_id));
-- The read-only owner account stays read-only here too.
drop policy if exists owner_no_insert on public.exam_papers;
create policy owner_no_insert on public.exam_papers as restrictive for insert to authenticated with check (not public.is_owner());
drop policy if exists owner_no_update on public.exam_papers;
create policy owner_no_update on public.exam_papers as restrictive for update to authenticated using (not public.is_owner());
drop policy if exists owner_no_delete on public.exam_papers;
create policy owner_no_delete on public.exam_papers as restrictive for delete to authenticated using (not public.is_owner());

commit;
