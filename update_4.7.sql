-- Version 4.7: attendance taken without internet. For both schools; run after update_4.6.sql. Safe to run again.
-- The app keeps it on the phone and sends it here, at most 3 days later.
begin;

alter table public.staff_attendance add column if not exists offline_in boolean not null default false;
alter table public.staff_attendance add column if not exists offline_out boolean not null default false;

-- As in 4.5, plus: a time sent by offline_staff() (below) is the phone's time and is marked as such.
create or replace function public.staff_stamp() returns trigger language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Karachi')::date;
  kept timestamptz := nullif(current_setting('app.offline_at', true), '')::timestamptz;
  stamp timestamptz; on_day date;
begin
  if auth.jwt() ->> 'email' is null then return new; end if;  -- SQL Editor
  stamp := coalesce(kept, now());
  on_day := (stamp at time zone 'Asia/Karachi')::date;
  if my_role() = 'head' then
    if tg_op = 'INSERT' then
      if new.date > today then raise exception 'not a future day'; end if;
      new.check_in := null; new.check_out := null; new.offline_in := false; new.offline_out := false;
    else
      new.email := old.email; new.date := old.date; new.check_in := old.check_in; new.check_out := old.check_out;
      new.offline_in := old.offline_in; new.offline_out := old.offline_out;
    end if;
    new.set_by := my_email();
  elsif tg_op = 'INSERT' then
    new.email := my_email(); new.date := on_day; new.check_in := stamp; new.check_out := null;
    new.status := ''; new.reason := ''; new.set_by := '';
    new.offline_in := kept is not null; new.offline_out := false;
  else
    if old.check_out is not null or old.date <> on_day or old.status <> '' then
      raise exception 'this day is closed';
    end if;
    new.email := old.email; new.date := old.date;
    new.status := old.status; new.reason := old.reason; new.set_by := old.set_by;
    if old.check_in is null then  -- the Head Admin's mark was taken back: this is the check-in
      new.check_in := stamp; new.check_out := null; new.offline_in := kept is not null; new.offline_out := false;
    else
      new.check_in := old.check_in; new.check_out := stamp; new.offline_in := old.offline_in; new.offline_out := kept is not null;
    end if;
  end if;
  return new;
end $$;

-- A check-in or check-out pressed without internet. Returns 'ok', 'exists' (already recorded) or 'head' (the Head Admin marked that day).
create or replace function public.offline_staff(p_kind text, p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare me text := my_email(); on_day date := (p_at at time zone 'Asia/Karachi')::date; row staff_attendance;
begin
  if my_role() is null or my_role() not in ('teacher','accountant','admission_officer') or is_owner() then raise exception 'offline: not allowed'; end if;
  if p_at is null or p_at > now() + interval '10 minutes' then raise exception 'offline: the phone time is wrong'; end if;
  if on_day < (now() at time zone 'Asia/Karachi')::date - 3 then raise exception 'offline: older than 3 days'; end if;
  select * into row from staff_attendance where email = me and date = on_day for update;
  if row.status <> '' then return 'head'; end if;
  perform set_config('app.offline_at', p_at::text, true);
  if p_kind = 'in' then
    if row.id is null then insert into staff_attendance (email, date) values (me, on_day);
    elsif row.check_in is null then update staff_attendance set check_in = p_at where id = row.id;
    else perform set_config('app.offline_at', '', true); return 'exists'; end if;
  elsif p_kind = 'out' then
    if row.check_in is null or p_at <= row.check_in then raise exception 'offline: no check-in before this check-out'; end if;
    if row.check_out is not null then perform set_config('app.offline_at', '', true); return 'exists'; end if;
    update staff_attendance set check_out = p_at where id = row.id;
  else raise exception 'offline: not allowed';
  end if;
  perform set_config('app.offline_at', '', true);
  return 'ok';
end $$;

-- A class register taken without internet. A teacher: own classes, at most 3 days old. Returns the number saved.
create or replace function public.offline_attendance(p_class bigint, p_date date, p_marks jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Karachi')::date; saved int;
begin
  if my_role() is null or is_owner() or not (my_role() = 'head' or (my_role() = 'teacher' and teaches(p_class))) then raise exception 'offline: not allowed'; end if;
  if p_date > today then raise exception 'offline: a future day'; end if;
  if my_role() <> 'head' and p_date < today - 3 then raise exception 'offline: older than 3 days'; end if;
  insert into attendance (student_id, class_id, date, status)
  select s.id, p_class, p_date, m.value
  from jsonb_each_text(p_marks) m join students s on s.id = m.key::bigint
  where s.class_id = p_class and s.active and m.value in ('present','absent','late')
  on conflict (student_id, class_id, date) do update set status = excluded.status;
  get diagnostics saved = row_count;
  return saved;
end $$;

revoke all on function public.offline_staff(text, timestamptz), public.offline_attendance(bigint, date, jsonb) from public, anon;
grant execute on function public.offline_staff(text, timestamptz), public.offline_attendance(bigint, date, jsonb) to authenticated;

commit;
