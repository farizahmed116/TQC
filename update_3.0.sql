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
