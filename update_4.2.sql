-- Version 4.2: locked Head Admins and a developer account that sees no school data.
-- For both schools; run in each school's own project, after update_4.1.sql. Safe to run again.
-- No email addresses belong in this file: the repository is public.
begin;

alter table public.allowed_users add column if not exists locked boolean not null default false;

-- A locked head or the developer account can only be changed in the SQL Editor.
create or replace function public.protect_owner() returns trigger language plpgsql as $$
begin
  if auth.jwt() ->> 'email' is null then  -- SQL Editor, not the app
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    if new.owner or new.locked then raise exception 'this can only be set in the SQL Editor'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.owner or old.locked then raise exception 'this account cannot be removed'; end if;
    return old;
  end if;
  if new.owner is distinct from old.owner or new.locked is distinct from old.locked then
    raise exception 'this can only be set in the SQL Editor';
  end if;
  if (old.owner or old.locked) and (new.email <> old.email or new.role <> old.role or not new.active
      or old.email <> lower(auth.jwt() ->> 'email')) then
    raise exception 'this account cannot be changed';
  end if;
  return new;
end $$;

-- The developer account reads no school data and changes no users.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'allowed_users' loop
    execute format('drop policy if exists owner_no_read on public.%I', t);
    execute format('create policy owner_no_read on public.%I as restrictive for select to authenticated using (not public.is_owner())', t);
  end loop;
end $$;
drop policy if exists owner_own_row on public.allowed_users;
create policy owner_own_row on public.allowed_users as restrictive for select to authenticated
  using (not public.is_owner() or email = public.my_email());
drop policy if exists owner_no_insert on public.allowed_users;
create policy owner_no_insert on public.allowed_users as restrictive for insert to authenticated with check (not public.is_owner());
drop policy if exists owner_no_update on public.allowed_users;
create policy owner_no_update on public.allowed_users as restrictive for update to authenticated using (not public.is_owner());
drop policy if exists owner_no_delete on public.allowed_users;
create policy owner_no_delete on public.allowed_users as restrictive for delete to authenticated using (not public.is_owner());

create or replace function public.staff_names() returns table (email text, full_name text)
language sql stable security definer set search_path = public as $$
  select a.email, coalesce(nullif(btrim(a.full_name), ''), u.raw_user_meta_data ->> 'full_name', '')
  from allowed_users a left join auth.users u on lower(u.email) = a.email
  where my_role() in ('head','accountant') and not is_owner()
$$;

-- Run from the SQL Editor only:  select * from public.set_accounts('head email', 'developer email');
create or replace function public.set_accounts(head_email text, developer_email text)
returns setof public.allowed_users language plpgsql as $$
begin
  if lower(btrim(head_email)) = lower(btrim(developer_email)) then
    raise exception 'the head and the developer must be different accounts';
  end if;
  insert into public.allowed_users (email, role, active, locked, owner)
  values (lower(btrim(head_email)), 'head', true, true, false)
  on conflict on constraint allowed_users_pkey do update set role = 'head', active = true, locked = true, owner = false;
  insert into public.allowed_users (email, role, active, locked, owner)
  values (lower(btrim(developer_email)), 'head', true, false, true)
  on conflict on constraint allowed_users_pkey do update set role = 'head', active = true, locked = false, owner = true;
  return query select * from public.allowed_users order by locked desc, owner desc, email;
end $$;
revoke all on function public.set_accounts(text, text) from public, anon, authenticated;

commit;
