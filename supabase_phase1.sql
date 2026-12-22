-- TQC phase 1. Run once in the Supabase SQL Editor (safe to run again).
-- Never put real emails or student data in this file: the repository is public.
begin;

-- Users: invitation only, three roles. Old 'attendance' accounts become teachers.
alter table public.allowed_users add column if not exists full_name text not null default '';
alter table public.allowed_users add column if not exists active boolean not null default true;
alter table public.allowed_users drop constraint if exists allowed_users_role_check;
update public.allowed_users set role = 'teacher' where role = 'attendance';
alter table public.allowed_users add constraint allowed_users_role_check check (role in ('head','accountant','teacher'));

create or replace function public.my_email() returns text language sql stable as
$$ select lower(auth.jwt() ->> 'email') $$;

create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from allowed_users where email = my_email() and active $$;

create table if not exists public.classes (
  id bigint generated always as identity primary key,
  name text not null unique check (btrim(name) <> ''),
  active boolean not null default true
);
create table if not exists public.subjects (
  id bigint generated always as identity primary key,
  class_id bigint not null references public.classes(id),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true,
  unique (class_id, name)
);
create sequence if not exists public.student_no_seq;
create table if not exists public.students (
  id bigint generated always as identity primary key,
  student_no text not null unique default 'TQC-' || lpad(nextval('public.student_no_seq')::text, 4, '0'),
  name text not null check (btrim(name) <> ''),
  father_name text not null default '',
  class_id bigint references public.classes(id),
  guardian_phone text not null default '',
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.students add column if not exists date_of_birth date;
alter table public.students add column if not exists admission_date date not null default current_date;
alter table public.students add column if not exists guardian_name text not null default '';
create table if not exists public.assignments (
  id bigint generated always as identity primary key,
  teacher_email text not null references public.allowed_users(email),
  class_id bigint not null references public.classes(id),
  subject_id bigint references public.subjects(id)
);
create unique index if not exists assignments_once on public.assignments (teacher_email, class_id, coalesce(subject_id, 0));

create or replace function public.teaches(c bigint) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from assignments where teacher_email = my_email() and class_id = c) $$;

-- Activity log: written only by the triggers below.
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_email text,
  action text not null,
  table_name text not null,
  old_data jsonb,
  new_data jsonb
);
create or replace function public.log_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into activity_log (user_email, action, table_name, old_data, new_data)
  values (my_email(), tg_op, tg_table_name,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- There must always be at least one active Head Admin.
create or replace function public.keep_one_head() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from allowed_users where role = 'head' and active) then
    raise exception 'at least one active head is required';
  end if;
  return null;
end $$;
drop trigger if exists keep_one_head on public.allowed_users;
create trigger keep_one_head after update or delete on public.allowed_users for each statement execute function public.keep_one_head();

do $$ declare t text; begin
  foreach t in array array['allowed_users','classes','subjects','students','assignments'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function public.log_change()', t);
  end loop;
  foreach t in array array['allowed_users','classes','subjects','students','assignments','activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant insert, update on public.allowed_users, public.classes, public.subjects, public.students to authenticated;
grant insert, delete on public.assignments to authenticated;
grant usage on sequence public.student_no_seq to authenticated;

drop policy if exists "read own role" on public.allowed_users;
drop policy if exists users_read on public.allowed_users;
create policy users_read on public.allowed_users for select to authenticated
  using (email = my_email() or my_role() = 'head');

do $$ declare t text; begin
  foreach t in array array['allowed_users','classes','subjects','students'] loop
    execute format('drop policy if exists head_add on public.%I', t);
    execute format('create policy head_add on public.%I for insert to authenticated with check (my_role() = ''head'')', t);
    execute format('drop policy if exists head_edit on public.%I', t);
    execute format('create policy head_edit on public.%I for update to authenticated using (my_role() = ''head'') with check (my_role() = ''head'')', t);
  end loop;
end $$;

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (my_role() in ('head','accountant') or (my_role() = 'teacher' and teaches(id)));
drop policy if exists subjects_read on public.subjects;
create policy subjects_read on public.subjects for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id)));
drop policy if exists students_read on public.students;
create policy students_read on public.students for select to authenticated
  using (my_role() in ('head','accountant') or (my_role() = 'teacher' and teaches(class_id)));
drop policy if exists assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teacher_email = my_email()));
drop policy if exists assignments_add on public.assignments;
create policy assignments_add on public.assignments for insert to authenticated with check (my_role() = 'head');
drop policy if exists assignments_remove on public.assignments;
create policy assignments_remove on public.assignments for delete to authenticated using (my_role() = 'head');
drop policy if exists log_read on public.activity_log;
create policy log_read on public.activity_log for select to authenticated using (my_role() = 'head');

-- Live updates on every screen.
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['allowed_users','classes','subjects','students','assignments'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
commit;
