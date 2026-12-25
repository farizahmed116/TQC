-- Version 4.3: the developer account is not shown to anyone else.
-- For both schools; run in each school's own project, after update_4.2.sql. Safe to run again.
begin;

create or replace function public.hidden_account(who text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from allowed_users where owner and email = lower(who))
$$;
revoke all on function public.hidden_account(text) from public, anon;
grant execute on function public.hidden_account(text) to authenticated;

drop policy if exists developer_hidden on public.allowed_users;
create policy developer_hidden on public.allowed_users as restrictive for select to authenticated
  using (not owner or email = public.my_email());

-- Older history lines about that account are hidden too.
drop policy if exists developer_hidden on public.activity_log;
create policy developer_hidden on public.activity_log as restrictive for select to authenticated
  using (not public.hidden_account(user_email)
    and not (table_name = 'allowed_users' and public.hidden_account(coalesce(new_data ->> 'email', old_data ->> 'email'))));

create or replace function public.staff_names() returns table (email text, full_name text)
language sql stable security definer set search_path = public as $$
  select a.email, coalesce(nullif(btrim(a.full_name), ''), u.raw_user_meta_data ->> 'full_name', '')
  from allowed_users a left join auth.users u on lower(u.email) = a.email
  where my_role() in ('head','accountant') and not is_owner() and not a.owner
$$;

commit;
