-- Version 4.1: boy or girl on each student. For both schools; run in each school's own project. Safe to run again.
begin;
alter table public.students add column if not exists gender text not null default '';
alter table public.students drop constraint if exists students_gender_check;
alter table public.students add constraint students_gender_check check (gender in ('', 'm', 'f'));
commit;
