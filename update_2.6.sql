-- TQC 2.6: parent numbers for the Head Admin only, and teachers' comments. Run once in the Supabase SQL Editor (safe to run again).
begin;
-- The number moves to its own table, so teachers and the accountant cannot read it at all.
create table if not exists public.student_contacts (
  student_id bigint primary key references public.students(id),
  guardian_phone text not null default ''
);
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'students' and column_name = 'guardian_phone') then
    insert into public.student_contacts (student_id, guardian_phone)
      select id, guardian_phone from public.students where btrim(coalesce(guardian_phone, '')) <> ''
      on conflict (student_id) do nothing;
    alter table public.students drop column guardian_phone;
  end if;
end $$;
alter table public.student_contacts enable row level security;
revoke all on public.student_contacts from anon, authenticated;
grant select, insert, update on public.student_contacts to authenticated;
drop policy if exists contacts_head on public.student_contacts;
create policy contacts_head on public.student_contacts for all to authenticated using (my_role() = 'head') with check (my_role() = 'head');

-- A teacher reports something about a student; the Head Admin follows it up.
create table if not exists public.student_comments (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id),
  note text not null check (btrim(note) <> ''),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  resolved boolean not null default false,
  resolve_note text not null default '',
  resolved_at timestamptz
);
create or replace function public.comment_new() returns trigger language plpgsql as $$
begin
  new.created_by := lower(auth.jwt() ->> 'email'); new.created_at := now();
  new.resolved := false; new.resolve_note := ''; new.resolved_at := null;
  return new;
end $$;
-- What the teacher wrote is never edited; the Head Admin only adds the outcome.
create or replace function public.comment_edit() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'resolved' - 'resolve_note' - 'resolved_at') <> (to_jsonb(old) - 'resolved' - 'resolve_note' - 'resolved_at') then
    raise exception 'comment cannot be changed';
  end if;
  new.resolved_at := case when new.resolved then now() end;
  return new;
end $$;
drop trigger if exists comment_new on public.student_comments;
create trigger comment_new before insert on public.student_comments for each row execute function public.comment_new();
drop trigger if exists comment_edit on public.student_comments;
create trigger comment_edit before update on public.student_comments for each row execute function public.comment_edit();
alter table public.student_comments enable row level security;
revoke all on public.student_comments from anon, authenticated;
grant select, insert, update on public.student_comments to authenticated;
drop policy if exists comments_read on public.student_comments;
create policy comments_read on public.student_comments for select to authenticated
  using (my_role() = 'head' or (my_role() = 'teacher' and created_by = lower(auth.jwt() ->> 'email')));
drop policy if exists comments_add on public.student_comments;
create policy comments_add on public.student_comments for insert to authenticated
  with check (my_role() = 'head' or (my_role() = 'teacher' and exists (select 1 from students s where s.id = student_id and teaches(s.class_id))));
drop policy if exists comments_close on public.student_comments;
create policy comments_close on public.student_comments for update to authenticated using (my_role() = 'head') with check (my_role() = 'head');

do $$ declare t text; begin
  foreach t in array array['student_contacts','student_comments'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update on public.%I for each row execute function public.log_change()', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
commit;
