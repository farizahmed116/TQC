-- Version 4.6: messages between the Head Admin and staff, and salaries (Head Admin and Accountant).
-- For both schools; run in each school's own project, after update_4.5.sql. Safe to run again.
begin;

-- A message to a staff member, or (to_email empty) from a staff member to the Head Admin.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  from_email text not null default '',
  to_email text not null default '',
  body text not null check (btrim(body) <> '' and length(body) <= 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create or replace function public.message_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is null then return new; end if;  -- SQL Editor
  if tg_op = 'INSERT' then
    new.from_email := my_email(); new.created_at := now(); new.read_at := null;
  else
    new.from_email := old.from_email; new.to_email := old.to_email; new.body := old.body; new.created_at := old.created_at;
    new.read_at := coalesce(old.read_at, now());
  end if;
  return new;
end $$;
drop trigger if exists message_stamp on public.messages;
create trigger message_stamp before insert or update on public.messages for each row execute function public.message_stamp();
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, insert, update on public.messages to authenticated;
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (public.my_role() is not null and (from_email = public.my_email() or to_email = public.my_email() or (to_email = '' and public.my_role() = 'head')));
drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages for insert to authenticated with check (
  (public.my_role() = 'head' and exists (select 1 from public.allowed_users u where u.email = messages.to_email and u.role in ('teacher','accountant','admission_officer')))
  or (public.my_role() in ('teacher','accountant','admission_officer') and to_email = ''));
drop policy if exists messages_seen on public.messages;
create policy messages_seen on public.messages for update to authenticated
  using (to_email = public.my_email() or (to_email = '' and public.my_role() = 'head'))
  with check (to_email = public.my_email() or (to_email = '' and public.my_role() = 'head'));

create table if not exists public.staff_salaries (
  email text primary key,
  amount numeric(12,2) not null check (amount > 0)
);
create table if not exists public.salary_payments (
  id bigint generated always as identity primary key,
  email text not null,
  month date not null check (extract(day from month) = 1),
  base numeric(12,2) not null check (base >= 0),
  bonus numeric(12,2) not null default 0 check (bonus >= 0),
  deduction numeric(12,2) not null default 0 check (deduction >= 0),
  advance numeric(12,2) not null default 0 check (advance >= 0),
  net numeric(12,2) not null default 0 check (net > 0),
  fund text not null default 'fees' check (fund in ('fees','donation','zakat','sadaqah','fitrah','other')),
  method text not null default 'cash' check (method in ('cash','cheque','bank','online')),
  account text not null default '',
  note text not null default '',
  name text not null default '',
  paid_by text not null default '',
  paid_at timestamptz not null default now(),
  expense_id bigint references public.expenses(id),
  cancelled boolean not null default false
);
create unique index if not exists salary_once on public.salary_payments (email, month) where not cancelled;

-- Paying a salary writes the expense itself, so the two can never disagree.
create or replace function public.salary_pay() returns trigger language plpgsql security definer set search_path = public as $$
declare spent bigint;
begin
  new.net := new.base + new.bonus - new.deduction - new.advance;
  if new.net <= 0 then raise exception 'nothing to pay'; end if;
  new.name := coalesce((select coalesce(nullif(btrim(a.full_name), ''), u.raw_user_meta_data ->> 'full_name')
    from allowed_users a left join auth.users u on lower(u.email) = a.email where a.email = new.email), new.email);
  new.paid_by := my_email(); new.paid_at := now(); new.cancelled := false;
  insert into expenses (amount, category, fund, paid_to, note, method, account)
  values (new.net, 'salary', new.fund, new.name, to_char(new.month, 'MM/YYYY') || case when new.note <> '' then ' — ' || new.note else '' end, new.method, new.account)
  returning id into spent;
  new.expense_id := spent;
  return new;
end $$;
drop trigger if exists salary_pay on public.salary_payments;
create trigger salary_pay before insert on public.salary_payments for each row execute function public.salary_pay();
-- Cancelling that expense (Head Admin) cancels the salary, which can then be paid again.
create or replace function public.salary_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cancelled and not old.cancelled then update salary_payments set cancelled = true where expense_id = new.id; end if;
  return null;
end $$;
drop trigger if exists salary_cancel on public.expenses;
create trigger salary_cancel after update on public.expenses for each row execute function public.salary_cancel();

alter table public.staff_salaries enable row level security;
alter table public.salary_payments enable row level security;
revoke all on public.staff_salaries, public.salary_payments from anon, authenticated;
grant select, insert, update, delete on public.staff_salaries to authenticated;
grant select, insert on public.salary_payments to authenticated;
drop policy if exists salaries_read on public.staff_salaries;
create policy salaries_read on public.staff_salaries for select to authenticated using (public.my_role() in ('head','accountant'));
drop policy if exists salaries_write on public.staff_salaries;
create policy salaries_write on public.staff_salaries for all to authenticated using (public.my_role() = 'head') with check (public.my_role() = 'head');
drop policy if exists payments_read on public.salary_payments;
create policy payments_read on public.salary_payments for select to authenticated using (public.my_role() in ('head','accountant'));
drop policy if exists payments_add on public.salary_payments;
create policy payments_add on public.salary_payments for insert to authenticated with check (public.my_role() in ('head','accountant'));

-- The Accountant sees the month's counts only, never anyone's times. Same rules as the monthly report.
create or replace function public.staff_days(p_month date) returns table(email text, present int, leave int, absent int)
language sql stable security definer set search_path = public as $$
  with marks as (
    select a.email, a.date, coalesce(nullif(a.status, ''), case when a.check_in is not null then 'present' else '' end) as state
    from staff_attendance a where a.date >= p_month and a.date < p_month + interval '1 month'),
  working as (select distinct m.date from marks m where m.state <> '' and m.date not in (select h.date from staff_holidays h))
  select u.email,
    (select count(*) from marks m where m.email = u.email and m.state = 'present')::int,
    (select count(*) from marks m where m.email = u.email and m.state = 'leave')::int,
    (select count(*) from working w left join marks m on m.email = u.email and m.date = w.date
      where m.state = 'absent' or coalesce(m.state, '') = '' and w.date <> (now() at time zone 'Asia/Karachi')::date)::int
  from allowed_users u
  where u.role in ('teacher','accountant','admission_officer') and public.my_role() in ('head','accountant') and not public.is_owner()
$$;
revoke all on function public.staff_days(date) from public, anon;
grant execute on function public.staff_days(date) to authenticated;

-- The developer account sees and writes none of this.
do $$ declare t text; begin
  foreach t in array array['messages','staff_salaries','salary_payments'] loop
    execute format('drop policy if exists owner_no_read on public.%I', t);
    execute format('create policy owner_no_read on public.%I as restrictive for select to authenticated using (not public.is_owner())', t);
    execute format('drop policy if exists owner_no_insert on public.%I', t);
    execute format('create policy owner_no_insert on public.%I as restrictive for insert to authenticated with check (not public.is_owner())', t);
    execute format('drop policy if exists owner_no_update on public.%I', t);
    execute format('create policy owner_no_update on public.%I as restrictive for update to authenticated using (not public.is_owner())', t);
    execute format('drop policy if exists owner_no_delete on public.%I', t);
    execute format('create policy owner_no_delete on public.%I as restrictive for delete to authenticated using (not public.is_owner())', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;
