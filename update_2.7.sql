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
