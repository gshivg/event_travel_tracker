-- =====================================================================
-- Migration 006: Events (Ganga Aarti visit, banquet, ...) for guest itineraries.
-- Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

create table if not exists public.events (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  starts_at      timestamptz,
  ends_at        timestamptz,
  place_id       uuid references public.places (id) on delete set null,      -- venue
  meet_at        timestamptz,                                               -- when guests gather / leave
  meet_place_id  uuid references public.places (id) on delete set null,      -- where they gather
  group_trip_id  uuid references public.group_trips (id) on delete set null, -- the buses for it, if any
  for_all        boolean not null default true,  -- ticked by default in every guest's itinerary
  guest_note     text,                           -- printed on itineraries: dress code, what to bring
  notes          text,                           -- team only, never printed for guests
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
drop trigger if exists events_log on public.events;
create trigger events_log after insert or update or delete on public.events for each row execute function public.log_activity();

alter table public.events enable row level security;
drop policy if exists "events read" on public.events;
drop policy if exists "events write" on public.events;
create policy "events read"  on public.events for select using (public.is_member());
create policy "events write" on public.events for all using (public.is_manager()) with check (public.is_manager());

grant select, insert, update, delete on public.events to authenticated;

-- Make the API see the new table straight away.
notify pgrst, 'reload schema';
