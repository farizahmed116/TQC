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
