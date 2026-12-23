-- Madrasa Darul Furqan: run this whole file once in the NEW Supabase project's SQL Editor.
-- Run once in the Supabase SQL Editor. Add real emails in the Table Editor, never in this file.
create table public.allowed_users (
  email text primary key check (email = lower(email)),
  role  text not null check (role in ('head','teacher','attendance'))
);
alter table public.allowed_users enable row level security;

-- Each signed-in person can read only their own row. No one can write through the app.
create policy "read own role" on public.allowed_users
  for select to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

-- New tables are not exposed automatically: allow signed-in users to read (RLS still applies).
grant select on public.allowed_users to authenticated;

-- TQC database. Run the whole file in the Supabase SQL Editor (safe to run again).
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


-- Attendance: one mark per student, class and day. Corrections are logged.
create table if not exists public.attendance (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id),
  class_id bigint not null references public.classes(id),
  date date not null check (date <= current_date + 1),
  status text not null check (status in ('present','absent','late')),
  marked_by text,
  marked_at timestamptz not null default now(),
  unique (student_id, class_id, date)
);
create or replace function public.stamp_attendance() returns trigger language plpgsql as $$
begin
  new.marked_by := my_email();
  new.marked_at := now();
  return new;
end $$;
drop trigger if exists stamp on public.attendance;
create trigger stamp before insert or update on public.attendance for each row execute function public.stamp_attendance();
drop trigger if exists log_change on public.attendance;
create trigger log_change after update on public.attendance for each row
  when (old.status is distinct from new.status) execute function public.log_change();

-- Fees in Pakistani rupees. 'paid' is kept by the database from the payments.
create sequence if not exists public.invoice_no_seq;
create sequence if not exists public.receipt_no_seq;
create table if not exists public.fee_invoices (
  id bigint generated always as identity primary key,
  invoice_no text not null unique default 'INV-' || lpad(nextval('public.invoice_no_seq')::text, 5, '0'),
  student_id bigint not null references public.students(id),
  month date not null check (extract(day from month) = 1),
  title text not null default '',
  amount numeric(12,2) not null check (amount > 0),
  paid numeric(12,2) not null default 0,
  due_date date,
  created_by text,
  created_at timestamptz not null default now(),
  unique (student_id, month, title)
);
create table if not exists public.fee_payments (
  id bigint generated always as identity primary key,
  receipt_no text not null unique default 'RCP-' || lpad(nextval('public.receipt_no_seq')::text, 5, '0'),
  invoice_id bigint not null references public.fee_invoices(id),
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'cash' check (method in ('cash','bank','online')),
  received_by text,
  created_at timestamptz not null default now()
);
create or replace function public.stamp_invoice() returns trigger language plpgsql as $$
begin
  new.paid := 0;
  new.created_by := my_email();
  return new;
end $$;
drop trigger if exists stamp on public.fee_invoices;
create trigger stamp before insert on public.fee_invoices for each row execute function public.stamp_invoice();

-- Refuses a payment larger than what is still owed. The row lock stops two people paying twice.
create or replace function public.check_payment() returns trigger language plpgsql security definer set search_path = public as $$
declare due numeric;
begin
  select amount - paid into due from fee_invoices where id = new.invoice_id for update;
  if new.amount > due then
    raise exception 'payment is larger than the balance';
  end if;
  new.received_by := my_email();
  return new;
end $$;
drop trigger if exists check_payment on public.fee_payments;
create trigger check_payment before insert on public.fee_payments for each row execute function public.check_payment();

create or replace function public.sum_payments() returns trigger language plpgsql security definer set search_path = public as $$
declare i bigint := coalesce(new.invoice_id, old.invoice_id);
begin
  update fee_invoices set paid = (select coalesce(sum(amount), 0) from fee_payments where invoice_id = i) where id = i;
  return null;
end $$;
drop trigger if exists sum_payments on public.fee_payments;
create trigger sum_payments after insert or delete on public.fee_payments for each row execute function public.sum_payments();

do $$ declare t text; begin
  foreach t in array array['fee_invoices','fee_payments'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or delete on public.%I for each row execute function public.log_change()', t);
  end loop;
  foreach t in array array['attendance','fee_invoices','fee_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
  end loop;
end $$;
grant update on public.attendance to authenticated;
grant delete on public.fee_invoices, public.fee_payments to authenticated;
grant usage on sequence public.invoice_no_seq, public.receipt_no_seq to authenticated;

drop policy if exists attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id)));
drop policy if exists attendance_add on public.attendance;
create policy attendance_add on public.attendance for insert to authenticated
  with check ((my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id)))
    and exists (select 1 from students s where s.id = student_id and s.class_id = attendance.class_id));
drop policy if exists attendance_edit on public.attendance;
create policy attendance_edit on public.attendance for update to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id)))
  with check (my_role() = 'head' or (my_role() = 'teacher' and teaches(class_id)));

do $$ declare t text; begin
  foreach t in array array['fee_invoices','fee_payments'] loop
    execute format('drop policy if exists money_read on public.%I', t);
    execute format('create policy money_read on public.%I for select to authenticated using (my_role() in (''head'',''accountant''))', t);
    execute format('drop policy if exists money_add on public.%I', t);
    execute format('create policy money_add on public.%I for insert to authenticated with check (my_role() in (''head'',''accountant''))', t);
  end loop;
end $$;
-- Only the Head Admin can cancel, and never an invoice that has money against it.
drop policy if exists invoice_remove on public.fee_invoices;
create policy invoice_remove on public.fee_invoices for delete to authenticated using (my_role() = 'head' and paid = 0);
drop policy if exists payment_remove on public.fee_payments;
create policy payment_remove on public.fee_payments for delete to authenticated using (my_role() = 'head');

-- Class times: each teacher's daily start and end time per class and subject.
alter table public.assignments add column if not exists start_time time;
alter table public.assignments add column if not exists end_time time;
alter table public.assignments drop constraint if exists assignments_times;
alter table public.assignments add constraint assignments_times check (end_time > start_time);
grant update (start_time, end_time) on public.assignments to authenticated;
drop policy if exists assignments_edit on public.assignments;
create policy assignments_edit on public.assignments for update to authenticated
  using (my_role() = 'head') with check (my_role() = 'head');

-- Live updates on every screen.
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['allowed_users','classes','subjects','students','assignments','attendance','fee_invoices','fee_payments'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
commit;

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

-- TQC 2.3: show staff names instead of email addresses. Run once in the Supabase SQL Editor (safe to run again).
begin;
-- The name the Head Admin typed; if empty, the name on the Google account.
create or replace function public.staff_names() returns table (email text, full_name text)
language sql stable security definer set search_path = public as $$
  select a.email, coalesce(nullif(btrim(a.full_name), ''), u.raw_user_meta_data ->> 'full_name', '')
  from allowed_users a left join auth.users u on lower(u.email) = a.email
  where my_role() in ('head','accountant')
$$;
revoke all on function public.staff_names() from public, anon;
grant execute on function public.staff_names() to authenticated;
commit;

-- TQC 2.5: donations with numbered receipts. Run once in the Supabase SQL Editor (safe to run again).
begin;
create table if not exists public.donations (
  id bigint generated always as identity primary key,
  receipt_no bigint not null unique,
  donor_name text not null check (btrim(donor_name) <> ''),
  donor_phone text not null default '',
  amount numeric(12,2) not null check (amount > 0),
  fund text not null default 'donation' check (fund in ('zakat','sadaqah','donation','fitrah','other')),
  purpose text not null default '',
  method text not null default 'cash' check (method in ('cash','cheque','draft','bank','online')),
  ref_no text not null default '',
  received_on date not null default ((now() at time zone 'Asia/Karachi')::date),
  received_by text not null default '',
  cancelled boolean not null default false,
  cancel_reason text not null default '',
  created_at timestamptz not null default now()
);
-- The database numbers the receipts 1, 2, 3 with no gaps and records who received the money.
create or replace function public.donation_new() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('donations.receipt_no'));
  select coalesce(max(receipt_no), 0) + 1 into new.receipt_no from donations;
  new.received_by := lower(auth.jwt() ->> 'email');
  new.cancelled := false; new.cancel_reason := '';
  return new;
end $$;
-- A saved receipt never changes; it can only be cancelled, once, with a reason.
create or replace function public.donation_edit() returns trigger language plpgsql as $$
begin
  if old.cancelled or not new.cancelled or btrim(new.cancel_reason) = ''
     or (to_jsonb(new) - 'cancelled' - 'cancel_reason') <> (to_jsonb(old) - 'cancelled' - 'cancel_reason') then
    raise exception 'receipt cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists donation_new on public.donations;
create trigger donation_new before insert on public.donations for each row execute function public.donation_new();
drop trigger if exists donation_edit on public.donations;
create trigger donation_edit before update on public.donations for each row execute function public.donation_edit();
alter table public.donations enable row level security;
revoke all on public.donations from anon, authenticated;
grant select, insert, update on public.donations to authenticated;
drop policy if exists donations_read on public.donations;
create policy donations_read on public.donations for select to authenticated using (my_role() in ('head','accountant'));
drop policy if exists donations_add on public.donations;
create policy donations_add on public.donations for insert to authenticated with check (my_role() in ('head','accountant'));
drop policy if exists donations_cancel on public.donations;
create policy donations_cancel on public.donations for update to authenticated using (my_role() = 'head') with check (my_role() = 'head');
drop trigger if exists log_change on public.donations;
create trigger log_change after insert or update on public.donations for each row execute function public.log_change();
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'donations') then
    alter publication supabase_realtime add table public.donations;
  end if;
end $$;
commit;

-- TQC 2.6: parent numbers for the Head Admin only, and teachers' comments. Run once in the Supabase SQL Editor (safe to run again).
begin;
-- The number moves to its own table, so teachers and the accountant cannot read it at all.
create table if not exists public.student_contacts (
  student_id bigint primary key references public.students(id),
  guardian_phone text not null default ''
);
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'students' and column_name = 'guardian_phone') then
    insert into public.student_contacts (student_id, guardian_phone)
      select id, guardian_phone from public.students where btrim(coalesce(guardian_phone, '')) <> ''
      on conflict (student_id) do nothing;
    alter table public.students drop column guardian_phone;
  end if;
end $$;
alter table public.student_contacts enable row level security;
revoke all on public.student_contacts from anon, authenticated;
grant select, insert, update on public.student_contacts to authenticated;
drop policy if exists contacts_head on public.student_contacts;
create policy contacts_head on public.student_contacts for all to authenticated using (my_role() = 'head') with check (my_role() = 'head');

-- A teacher reports something about a student; the Head Admin follows it up.
create table if not exists public.student_comments (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id),
  note text not null check (btrim(note) <> ''),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  resolved boolean not null default false,
  resolve_note text not null default '',
  resolved_at timestamptz
);
create or replace function public.comment_new() returns trigger language plpgsql as $$
begin
  new.created_by := lower(auth.jwt() ->> 'email'); new.created_at := now();
  new.resolved := false; new.resolve_note := ''; new.resolved_at := null;
  return new;
end $$;
-- What the teacher wrote is never edited; the Head Admin only adds the outcome.
create or replace function public.comment_edit() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'resolved' - 'resolve_note' - 'resolved_at') <> (to_jsonb(old) - 'resolved' - 'resolve_note' - 'resolved_at') then
    raise exception 'comment cannot be changed';
  end if;
  new.resolved_at := case when new.resolved then now() end;
  return new;
end $$;
drop trigger if exists comment_new on public.student_comments;
create trigger comment_new before insert on public.student_comments for each row execute function public.comment_new();
drop trigger if exists comment_edit on public.student_comments;
create trigger comment_edit before update on public.student_comments for each row execute function public.comment_edit();
alter table public.student_comments enable row level security;
revoke all on public.student_comments from anon, authenticated;
grant select, insert, update on public.student_comments to authenticated;
drop policy if exists comments_read on public.student_comments;
create policy comments_read on public.student_comments for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and created_by = lower(auth.jwt() ->> 'email')));
drop policy if exists comments_add on public.student_comments;
create policy comments_add on public.student_comments for insert to authenticated
  with check (my_role() = 'head' or (my_role() = 'teacher' and exists (select 1 from students s where s.id = student_id and teaches(s.class_id))));
drop policy if exists comments_close on public.student_comments;
create policy comments_close on public.student_comments for update to authenticated using (my_role() = 'head') with check (my_role() = 'head');

do $$ declare t text; begin
  foreach t in array array['student_contacts','student_comments'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update on public.%I for each row execute function public.log_change()', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
commit;

-- TQC 2.7: expenses. Run once in the Supabase SQL Editor (safe to run again).
begin;
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  spent_on date not null default ((now() at time zone 'Asia/Karachi')::date),
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'other' check (category in ('salary','rent','electricity','gas','water','stationery','repair','food','other')),
  fund text not null default 'fees' check (fund in ('fees','donation','zakat','sadaqah','fitrah','other')),
  paid_to text not null default '',
  note text not null default '',
  method text not null default 'cash' check (method in ('cash','cheque','bank','online')),
  created_by text not null default '',
  cancelled boolean not null default false,
  cancel_reason text not null default '',
  created_at timestamptz not null default now()
);
create or replace function public.expense_new() returns trigger language plpgsql as $$
begin
  new.created_by := lower(auth.jwt() ->> 'email'); new.cancelled := false; new.cancel_reason := '';
  return new;
end $$;
-- A saved expense never changes; it can only be cancelled, once, with a reason.
create or replace function public.expense_edit() returns trigger language plpgsql as $$
begin
  if old.cancelled or not new.cancelled or btrim(new.cancel_reason) = ''
     or (to_jsonb(new) - 'cancelled' - 'cancel_reason') <> (to_jsonb(old) - 'cancelled' - 'cancel_reason') then
    raise exception 'expense cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists expense_new on public.expenses;
create trigger expense_new before insert on public.expenses for each row execute function public.expense_new();
drop trigger if exists expense_edit on public.expenses;
create trigger expense_edit before update on public.expenses for each row execute function public.expense_edit();
alter table public.expenses enable row level security;
revoke all on public.expenses from anon, authenticated;
grant select, insert, update on public.expenses to authenticated;
drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses for select to authenticated using (my_role() in ('head','accountant'));
drop policy if exists expenses_add on public.expenses;
create policy expenses_add on public.expenses for insert to authenticated with check (my_role() in ('head','accountant'));
drop policy if exists expenses_cancel on public.expenses;
create policy expenses_cancel on public.expenses for update to authenticated using (my_role() = 'head') with check (my_role() = 'head');
drop trigger if exists log_change on public.expenses;
create trigger log_change after insert or update on public.expenses for each row execute function public.log_change();
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'expenses') then
    alter publication supabase_realtime add table public.expenses;
  end if;
end $$;
commit;

-- TQC 2.8: "owner" accounts that nobody can remove, demote or switch off from the app.
-- Owners are chosen only here in the SQL Editor. Safe to run again.
begin;
alter table public.allowed_users add column if not exists owner boolean not null default false;
create or replace function public.protect_owner() returns trigger language plpgsql as $$
begin
  if auth.jwt() ->> 'email' is null then  -- SQL Editor, not the app
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.owner then raise exception 'owner can only be set in the SQL Editor'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.owner then raise exception 'the owner account cannot be removed'; end if;
    return old;
  end if;
  if new.owner is distinct from old.owner then raise exception 'owner can only be set in the SQL Editor'; end if;
  if old.owner and (new.email <> old.email or new.role <> 'head' or not new.active) then
    raise exception 'the owner account cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists protect_owner on public.allowed_users;
create trigger protect_owner before insert or update or delete on public.allowed_users for each row execute function public.protect_owner();
commit;

-- TQC 2.9: an owner account can read everything but change only users. Run after update_2.8.sql. Safe to run again.
begin;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from allowed_users where email = lower(auth.jwt() ->> 'email') and owner) $$;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('allowed_users','activity_log') loop
    execute format('drop policy if exists owner_no_insert on public.%I', t);
    execute format('drop policy if exists owner_no_update on public.%I', t);
    execute format('drop policy if exists owner_no_delete on public.%I', t);
    execute format('create policy owner_no_insert on public.%I as restrictive for insert to authenticated with check (not public.is_owner())', t);
    execute format('create policy owner_no_update on public.%I as restrictive for update to authenticated using (not public.is_owner())', t);
    execute format('create policy owner_no_delete on public.%I as restrictive for delete to authenticated using (not public.is_owner())', t);
  end loop;
end $$;
commit;

-- TQC 3.0: money cannot be saved without its details. Run in EACH school's SQL Editor. Safe to run again.
begin;
alter table public.fee_payments add column if not exists account text not null default '';
alter table public.donations add column if not exists account text not null default '';
alter table public.expenses add column if not exists account text not null default '';
create or replace function public.require_money_details() returns trigger language plpgsql as $$
begin
  if new.method <> 'cash' and btrim(new.account) = '' then
    raise exception 'account is required unless the money is cash';
  end if;
  if tg_table_name = 'expenses' and btrim(to_jsonb(new) ->> 'paid_to') = '' then
    raise exception 'paid_to is required';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['fee_payments','donations','expenses'] loop
    execute format('drop trigger if exists money_details on public.%I', t);
    execute format('create trigger money_details before insert on public.%I for each row execute function public.require_money_details()', t);
  end loop;
end $$;
commit;

-- Student numbers of this school.
alter table public.students alter column student_no set default 'DF-' || lpad(nextval('public.student_no_seq')::text, 4, '0');
