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
