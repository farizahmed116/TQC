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
