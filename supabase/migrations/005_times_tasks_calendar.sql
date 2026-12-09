-- =====================================================================
-- Migration 005: choose which times matter on each road trip, and
-- put group-trip and e-buggy in-charges on the task list automatically,
-- and personal calendar feeds.
-- Needs migrations 003 and 004 first.
-- "Driver leaves by" is hidden by default (only pickup and drop times are shown);
-- tick it on a trip to show it again. Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

alter table public.transfers
  add column if not exists show_pickup   boolean not null default true,
  add column if not exists show_drop     boolean not null default true,
  add column if not exists show_dispatch boolean not null default false;

-- ---------- In-charges appear on the task list automatically ----------
alter table public.tasks add column if not exists source text;  -- set when a task is created automatically
create unique index if not exists tasks_source on public.tasks (source) where source is not null;

-- One task per team-member in-charge of a group trip (+ one unassigned task listing outside in-charges).
create or replace function public.sync_group_trip_tasks(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g      public.group_trips;
  route  text;
  names  text;
  descr  text;
  u      uuid;
  keep   text[] := '{}';
  st     public.task_status;
  prefix text := 'trip:' || p_id || ':';
begin
  select * into g from public.group_trips where id = p_id;
  if not found then
    delete from public.tasks where starts_with(source, prefix);
    return;
  end if;
  if g.status = 'cancelled' then
    delete from public.tasks where starts_with(source, prefix) and status <> 'done';
    return;
  end if;

  select coalesce(f.name, '?') || ' → ' || coalesce(t.name, '?') into route
    from (select 1) x
    left join public.places f on f.id = g.from_place_id
    left join public.places t on t.id = g.to_place_id;
  select string_agg(n, ', ') into names from (
    select coalesce(p.full_name, p.email) as n from unnest(g.incharge_ids) i join public.profiles p on p.id = i
    union all
    select concat_ws(' ', o ->> 'name', o ->> 'phone') from jsonb_array_elements(g.other_incharges) o
  ) z;
  descr := concat_ws(E'\n',
    'Group trip: ' || route,
    'Leaves ' || to_char(g.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM'),
    'Return ' || to_char(g.return_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM'),
    case when g.buses_needed is not null then 'Buses: ' || g.buses_needed || ' × ' || coalesce(g.seats_each || '-seater', 'bus') end,
    'In-charges: ' || coalesce(names, 'none'),
    'Who travels: ' || g.passengers,
    g.notes,
    '(Added automatically. Edit the trip on the Vehicles page; this task follows it.)');
  st := case when g.status = 'done' then 'done'::public.task_status else 'todo'::public.task_status end;

  foreach u in array g.incharge_ids loop
    if not exists (select 1 from public.profiles where id = u) then continue; end if;
    keep := keep || (prefix || u);
    insert into public.tasks (title, description, category, priority, due_at, assignee_id, created_by, source, status)
    values ('In-charge: ' || g.title, descr, 'road', 'high', g.starts_at, u, auth.uid(), prefix || u, st)
    on conflict (source) where source is not null do update
      set title = excluded.title, description = excluded.description, due_at = excluded.due_at,
          status = case when g.status = 'done' then 'done'::public.task_status else public.tasks.status end;
  end loop;

  if jsonb_array_length(g.other_incharges) > 0 then
    keep := keep || (prefix || 'others');
    insert into public.tasks (title, description, category, priority, due_at, assignee_id, created_by, source, status)
    values ('In-charge: ' || g.title || ' (' || (select string_agg(o ->> 'name', ', ') from jsonb_array_elements(g.other_incharges) o) || ')',
            descr, 'road', 'high', g.starts_at, null, auth.uid(), prefix || 'others', st)
    on conflict (source) where source is not null do update
      set title = excluded.title, description = excluded.description, due_at = excluded.due_at,
          status = case when g.status = 'done' then 'done'::public.task_status else public.tasks.status end;
  end if;

  -- Someone was removed as in-charge: drop their open task (finished ones stay as history).
  delete from public.tasks where starts_with(source, prefix) and not (source = any (keep)) and status <> 'done';
end $$;

create or replace function public.group_trip_tasks_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.sync_group_trip_tasks(old.id);
    return old;
  end if;
  perform public.sync_group_trip_tasks(new.id);
  return new;
end $$;

drop trigger if exists group_trips_tasks on public.group_trips;
create trigger group_trips_tasks after insert or update or delete on public.group_trips
  for each row execute function public.group_trip_tasks_trigger();

-- The task itself now notifies the in-charge, so drop the separate "you are an in-charge" message.
drop trigger if exists group_trips_notify on public.group_trips;

-- E-buggy in-charge gets a task too.
create or replace function public.make_buggy_incharge_task(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare fleet text;
begin
  delete from public.tasks where source = 'buggies:incharge' and status <> 'done';
  update public.tasks set source = null where source = 'buggies:incharge';  -- keep a finished one as history
  if p_profile is null then return; end if;
  select string_agg(concat_ws(' ', name, '–', driver_name, driver_phone), E'\n' order by name) into fleet from public.buggies;
  insert into public.tasks (title, description, category, priority, assignee_id, created_by, source)
  values ('E-buggy in-charge',
          concat_ws(E'\n', 'Responsible for the campus e-buggies: drivers, routes and live tracking (E-buggies page).',
                    'Buggies:' || E'\n' || fleet, '(Added automatically.)'),
          'road', 'high', p_profile, auth.uid(), 'buggies:incharge');
end $$;

create or replace function public.sync_buggy_incharge_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.buggy_incharge_id is distinct from old.buggy_incharge_id then
    perform public.make_buggy_incharge_task(new.buggy_incharge_id);
  end if;
  return new;
end $$;

drop trigger if exists app_settings_buggy_task on public.app_settings;
create trigger app_settings_buggy_task after update on public.app_settings
  for each row execute function public.sync_buggy_incharge_task();

-- Coordinators (not only admins) may choose the buggy in-charge.
create or replace function public.set_buggy_incharge(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'Only coordinators and admins can do that' using errcode = '42501'; end if;
  update public.app_settings set buggy_incharge_id = p_profile where id = 1;
end $$;

grant execute on function public.sync_group_trip_tasks(uuid), public.group_trip_tasks_trigger(),
  public.sync_buggy_incharge_task(), public.make_buggy_incharge_task(uuid), public.set_buggy_incharge(uuid) to authenticated;

-- ---------- Personal calendar feeds (subscribe in Google / Apple / Outlook) ----------
create table if not exists public.calendar_tokens (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  token      text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table public.calendar_tokens enable row level security;
drop policy if exists "calendar_tokens own" on public.calendar_tokens;
create policy "calendar_tokens own" on public.calendar_tokens for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member());
grant select, insert, delete on public.calendar_tokens to authenticated;

-- Everything on one person's duty sheet, for their secret calendar link. Calendar apps are not logged in,
-- so the link itself is the key; it only ever returns that one person's items, and nothing once they are deactivated.
create or replace function public.calendar_feed(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid; result jsonb;
begin
  select t.user_id into uid
    from public.calendar_tokens t join public.profiles p on p.id = t.user_id
   where t.token = p_token and p.active;
  if uid is null then return null; end if;
  select jsonb_build_object(
    'person', (select coalesce(full_name, email) from public.profiles where id = uid),
    'settings', (select to_jsonb(s) from public.app_settings s where id = 1),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'description', description, 'due_at', due_at, 'priority', priority))
        from public.tasks where assignee_id = uid and status <> 'done' and due_at is not null), '[]'::jsonb),
    'trips', coalesce((
      select jsonb_agg(to_jsonb(tr) || jsonb_build_object(
               'guest', d.full_name, 'from_name', fp.name, 'to_name', tp.name, 'vehicle', v.reg_number,
               'driver', v.driver_name, 'driver_phone', v.driver_phone, 'flight', f.flight_number))
        from public.transfers tr
        join public.dignitaries d on d.id = tr.dignitary_id
        left join public.places fp on fp.id = tr.from_place_id
        left join public.places tp on tp.id = tr.to_place_id
        left join public.vehicles v on v.id = tr.vehicle_id
        left join public.flights f on f.id = tr.flight_id
       where tr.escort_id = uid and tr.status <> 'cancelled'), '[]'::jsonb),
    'group_trips', coalesce((
      select jsonb_agg(to_jsonb(g) || jsonb_build_object('from_name', fp.name, 'to_name', tp.name))
        from public.group_trips g
        left join public.places fp on fp.id = g.from_place_id
        left join public.places tp on tp.id = g.to_place_id
       where uid = any (g.incharge_ids) and g.status <> 'cancelled'), '[]'::jsonb),
    'reminders', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'notes', notes, 'remind_at', remind_at))
        from public.reminders where done_at is null and (created_by = uid or uid = any (people))), '[]'::jsonb)
  ) into result;
  return result;
end $$;
grant execute on function public.calendar_feed(text) to anon, authenticated;

-- Create tasks for in-charges already entered.
select public.sync_group_trip_tasks(id) from public.group_trips;
select public.make_buggy_incharge_task(buggy_incharge_id) from public.app_settings
 where id = 1 and buggy_incharge_id is not null
   and not exists (select 1 from public.tasks where source = 'buggies:incharge');

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
