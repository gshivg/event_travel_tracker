-- =====================================================================
-- Migration 004: Group trips (buses) with in-charges, and Reminders.
-- Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

-- ---------- Group trips (buses) and their in-charges ----------------
create table if not exists public.group_trips (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  status          text not null default 'planned' check (status in ('planned', 'confirmed', 'done', 'cancelled')),
  starts_at       timestamptz,
  return_at       timestamptz,
  from_place_id   uuid references public.places (id) on delete set null,
  to_place_id     uuid references public.places (id) on delete set null,
  buses_needed    int,
  seats_each      int,
  passengers      text,                                -- who travels, e.g. "Students with banquet passes"
  vehicle_ids     uuid[] not null default '{}',        -- buses from the Vehicles list, once known
  incharge_ids    uuid[] not null default '{}',        -- team members in charge
  other_incharges jsonb  not null default '[]',        -- [{ "name": "...", "phone": "..." }] for people not on the team
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

drop trigger if exists group_trips_touch on public.group_trips;
create trigger group_trips_touch before update on public.group_trips for each row execute function public.touch_updated_at();
drop trigger if exists group_trips_log on public.group_trips;
create trigger group_trips_log after insert or update or delete on public.group_trips for each row execute function public.log_activity();

-- Tell team members when they are made an in-charge.
create or replace function public.notify_group_trip() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  foreach u in array coalesce(new.incharge_ids, '{}') loop
    if u is distinct from auth.uid()
       and (tg_op = 'INSERT' or not (u = any (coalesce(old.incharge_ids, '{}')))) then
      insert into public.notifications (user_id, title, body, link)
      values (u, 'You are an in-charge',
              new.title || coalesce(' · ' || to_char(new.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM'), ''),
              '/vehicles#trip-' || new.id);
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists group_trips_notify on public.group_trips;
create trigger group_trips_notify after insert or update on public.group_trips
  for each row execute function public.notify_group_trip();

alter table public.group_trips enable row level security;
drop policy if exists "group_trips read" on public.group_trips;
drop policy if exists "group_trips write" on public.group_trips;
create policy "group_trips read"  on public.group_trips for select using (public.is_member());
create policy "group_trips write" on public.group_trips for all using (public.is_manager()) with check (public.is_manager());

grant select, insert, update, delete on public.group_trips to authenticated;
grant execute on function public.notify_group_trip() to authenticated;

-- ---------- Reminders (anyone can add; tag people; due ones show as alerts) ----
create table if not exists public.reminders (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  notes      text,
  remind_at  timestamptz not null,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  people     uuid[] not null default '{}',   -- tagged team members (besides the creator)
  done_at    timestamptz,
  done_by    uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reminders_open on public.reminders (remind_at) where done_at is null;

-- Keep the creator fixed, never tag the creator twice, record who ticked it off.
create or replace function public.reminder_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    if new.done_at is not null and old.done_at is null then new.done_by := auth.uid(); end if;
  end if;
  if new.done_at is null then new.done_by := null; end if;
  new.people := array(select distinct u from unnest(coalesce(new.people, '{}')) u where u is distinct from new.created_by);
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists reminders_guard on public.reminders;
create trigger reminders_guard before insert or update on public.reminders
  for each row execute function public.reminder_guard();

-- Tagged people hear about it straight away; the creator hears when someone else ticks it off.
create or replace function public.notify_reminder() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid; who text; whenx text;
begin
  select coalesce(full_name, email) into who from public.profiles where id = coalesce(auth.uid(), new.created_by);
  whenx := to_char(new.remind_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM');
  foreach u in array new.people loop
    if u is distinct from auth.uid() and (tg_op = 'INSERT' or not (u = any (old.people))) then
      insert into public.notifications (user_id, title, body, link)
      values (u, 'Reminder from ' || coalesce(who, 'a teammate'), new.title || ' · ' || whenx, '/reminders#r-' || new.id);
    end if;
  end loop;
  if tg_op = 'UPDATE' and new.done_at is not null and old.done_at is null and new.created_by is distinct from auth.uid() then
    insert into public.notifications (user_id, title, body, link)
    values (new.created_by, coalesce(who, 'Someone') || ' completed a reminder', new.title, '/reminders#r-' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists reminders_notify on public.reminders;
create trigger reminders_notify after insert or update on public.reminders
  for each row execute function public.notify_reminder();

alter table public.reminders enable row level security;
drop policy if exists "reminders read" on public.reminders;
drop policy if exists "reminders add" on public.reminders;
drop policy if exists "reminders update" on public.reminders;
drop policy if exists "reminders delete" on public.reminders;
-- Only the creator and the people tagged see a reminder.
create policy "reminders read" on public.reminders for select
  using (public.is_member() and (created_by = auth.uid() or auth.uid() = any (people)));
create policy "reminders add" on public.reminders for insert
  with check (public.is_member() and created_by = auth.uid());
create policy "reminders update" on public.reminders for update
  using (public.is_member() and (created_by = auth.uid() or auth.uid() = any (people)))
  with check (public.is_member());
create policy "reminders delete" on public.reminders for delete
  using (created_by = auth.uid() or public.is_manager());

grant select, insert, update, delete on public.reminders to authenticated;
grant execute on function public.reminder_guard(), public.notify_reminder() to authenticated;

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
