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
