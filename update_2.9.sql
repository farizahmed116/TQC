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
