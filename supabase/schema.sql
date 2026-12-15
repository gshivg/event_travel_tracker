-- =====================================================================
-- IEEE ANTS – Travel & Accommodation Tracker
-- Run this whole file ONCE in Supabase → SQL Editor → New query → Run.
-- It is safe to re-run on an empty project only.
-- =====================================================================


-- ---------- Enums ----------------------------------------------------
create type public.app_role        as enum ('admin', 'coordinator', 'volunteer');
create type public.place_kind      as enum ('airport', 'station', 'hotel', 'guest_house', 'campus', 'other', 'hostel', 'venue');
create type public.stay_status     as enum ('planned', 'booked', 'checked_in', 'checked_out', 'cancelled');
create type public.flight_direction as enum ('arrival', 'departure');
create type public.transfer_kind   as enum ('pickup', 'drop', 'local');
create type public.transfer_status as enum ('planned', 'dispatched', 'at_pickup', 'in_transit', 'completed', 'cancelled');
create type public.task_status     as enum ('todo', 'in_progress', 'blocked', 'done');
create type public.task_priority   as enum ('low', 'medium', 'high', 'urgent');
create type public.task_category   as enum ('accommodation', 'air', 'road', 'general');

-- ---------- People & access -----------------------------------------
-- The invite list. Only emails in here can sign in.
create table public.allowed_emails (
  email      text primary key check (email = lower(email)),
  role       public.app_role not null default 'volunteer',
  full_name  text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  full_name  text,
  phone      text,
  role       public.app_role not null default 'volunteer',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Role helpers (security definer so RLS policies can call them cheaply)
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null
$$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() in ('admin', 'coordinator'), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

-- Block sign-ups from emails that are not on the invite list.
create or replace function public.check_allowed_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'EMAIL_NOT_INVITED: % is not on the invite list', new.email;
  end if;
  return new;
end $$;

create trigger before_auth_user_created
  before insert on auth.users
  for each row execute function public.check_allowed_email();

-- Create the profile on first sign-in.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  select new.id,
         lower(new.email),
         coalesce(a.full_name, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
         a.role
  from public.allowed_emails a
  where a.email = lower(new.email)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles in sync with the invite list (role change / removal).
create or replace function public.sync_allowed_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.profiles set active = false where email = old.email;
    return old;
  end if;
  update public.profiles
     set role = new.role, active = true,
         full_name = coalesce(public.profiles.full_name, new.full_name)
   where email = new.email;
  return new;
end $$;

create trigger allowed_emails_sync
  after insert or update or delete on public.allowed_emails
  for each row execute function public.sync_allowed_email();

-- Only admins may change role/active on a profile.
-- SECURITY INVOKER on purpose: current_user is the API role ("authenticated")
-- for requests from the app, and "postgres" inside the invite-list sync trigger.
create or replace function public.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.active is distinct from old.active
      or new.email is distinct from old.email)
     and current_user in ('authenticated', 'anon') then
    raise exception 'Roles are changed from the Team page (invite list) only';
  end if;
  return new;
end $$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------- Places, settings, routes --------------------------------
create table public.places (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  kind          public.place_kind not null default 'other',
  code          text,
  address       text,
  lat           double precision,
  lng           double precision,
  contact_phone text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Single-row settings used for dispatch-time calculations.
create table public.app_settings (
  id                    int primary key default 1 check (id = 1),
  event_name            text not null default 'IEEE ANTS',
  traffic_buffer_pct    int not null default 30,   -- extra % on top of map travel time
  fixed_buffer_min      int not null default 15,   -- extra minutes on every trip
  airport_reporting_min int not null default 120,  -- reach airport this long before departure
  arrival_exit_min      int not null default 30,   -- time from landing to guest reaching the car
  driver_lead_min       int not null default 20,   -- driver reaches hotel this early for drops
  updated_at            timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

-- Cached travel times between places (from OpenStreetMap / OSRM).
create table public.routes (
  from_place_id uuid not null references public.places (id) on delete cascade,
  to_place_id   uuid not null references public.places (id) on delete cascade,
  minutes       int not null,
  km            numeric(8, 1) not null,
  checked_at    timestamptz not null default now(),
  primary key (from_place_id, to_place_id)
);

-- ---------- Attendees (table keeps the name "dignitaries") ----------
create table public.dignitaries (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null,
  designation    text,
  organization   text,
  category       text,                -- e.g. Chief Guest, Keynote, Speaker, Guest
  diet           text,
  accessibility  text,
  protocol_notes text,
  notes          text,
  liaison_id     uuid references public.profiles (id) on delete set null,
  manage_travel  boolean not null default false, -- the team arranges their flights/cars
  manage_stay    boolean not null default false, -- the team arranges their accommodation
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Contact details kept separately so access can be restricted.
create table public.dignitary_contacts (
  dignitary_id      uuid primary key references public.dignitaries (id) on delete cascade,
  phone             text,
  email             text,
  alt_contact_name  text,
  alt_contact_phone text,
  updated_at        timestamptz not null default now()
);

-- ---------- Accommodation -------------------------------------------
create table public.stays (
  id           uuid primary key default gen_random_uuid(),
  dignitary_id uuid not null references public.dignitaries (id) on delete cascade,
  place_id     uuid references public.places (id) on delete restrict,
  room_number  text,
  check_in     timestamptz,
  check_out    timestamptz,
  status       public.stay_status not null default 'planned',
  sharing_with text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------- Air ------------------------------------------------------
create table public.flights (
  id               uuid primary key default gen_random_uuid(),
  dignitary_id     uuid not null references public.dignitaries (id) on delete cascade,
  direction        public.flight_direction not null,
  flight_number    text not null,
  airline          text,
  origin           text,
  destination      text,
  airport_id       uuid references public.places (id) on delete set null, -- our end (DED / DEL)
  terminal         text,
  scheduled_dep    timestamptz,
  scheduled_arr    timestamptz,
  estimated_dep    timestamptz,
  estimated_arr    timestamptz,
  live_status      text,
  live_checked_at  timestamptz,
  pnr              text,
  seat             text,                 -- 011
  ticket_path      text,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- Road -----------------------------------------------------
create table public.vehicles (
  id           uuid primary key default gen_random_uuid(),
  reg_number   text unique,                 -- optional (010): may be unknown until the vendor sends it
  vehicle_type text,
  capacity     int,
  driver_name  text,
  driver_phone text,
  vendor       text,
  notes        text,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.transfers (
  id               uuid primary key default gen_random_uuid(),
  dignitary_id     uuid not null references public.dignitaries (id) on delete cascade,
  flight_id        uuid references public.flights (id) on delete set null,
  kind             public.transfer_kind not null default 'local',
  from_place_id    uuid references public.places (id) on delete restrict,
  to_place_id      uuid references public.places (id) on delete restrict,
  pickup_at        timestamptz,   -- guest gets into the car
  dispatch_at      timestamptz,   -- driver must leave by
  reach_by         timestamptz,   -- driver at airport (arrival) / guest at airport (departure)
  travel_min       int,
  distance_km      numeric(8, 1),
  auto_schedule    boolean not null default true,
  show_pickup      boolean not null default true,   -- which times matter for this trip
  show_drop        boolean not null default true,
  show_dispatch    boolean not null default false,
  vehicle_id       uuid references public.vehicles (id) on delete set null,
  escort_id        uuid references public.profiles (id) on delete set null,
  status           public.transfer_status not null default 'planned',
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- Tasks ----------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  category     public.task_category not null default 'general',
  status       public.task_status not null default 'todo',
  priority     public.task_priority not null default 'medium',
  due_at       timestamptz,
  dignitary_id uuid references public.dignitaries (id) on delete set null,
  assignee_id  uuid references public.profiles (id) on delete set null,
  created_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks (id) on delete cascade,
  author_id  uuid default auth.uid() references public.profiles (id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);

-- ---------- Notifications & activity --------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create table public.activity_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  actor_name text,
  entity     text not null,
  entity_id  text,
  action     text not null,
  summary    text,
  changed    text[],
  created_at timestamptz not null default now()
);

-- ---------- Indexes --------------------------------------------------
create index on public.stays (dignitary_id);
create index on public.stays (place_id);
create index on public.flights (dignitary_id);
create index on public.transfers (dignitary_id);
create index on public.transfers (vehicle_id);
create index on public.transfers (escort_id);
create index on public.transfers (dispatch_at);
create index on public.tasks (assignee_id);
create index on public.tasks (status);
create index on public.task_comments (task_id);
create index on public.notifications (user_id, read_at);
create index on public.activity_log (created_at desc);

-- ---------- updated_at ----------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['places','app_settings','dignitaries','dignitary_contacts','stays','flights','vehicles','transfers','tasks']
  loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- Task completion timestamp
create or replace function public.task_completed_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = now();
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;
  return new;
end $$;

create trigger tasks_completed_at before insert or update on public.tasks
  for each row execute function public.task_completed_at();

-- ---------- Activity log (who changed what) --------------------------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb;
  oldrec  jsonb;
  label   text;
  changes text[];
  actor   text;
begin
  if tg_op = 'DELETE' then rec := to_jsonb(old); else rec := to_jsonb(new); end if;
  label := coalesce(rec ->> 'full_name', rec ->> 'title', rec ->> 'name', rec ->> 'reg_number',
                    rec ->> 'flight_number', rec ->> 'email', rec ->> 'room_number', rec ->> 'kind');
  if tg_op = 'UPDATE' then
    oldrec := to_jsonb(old);
    select array_agg(key) into changes
      from jsonb_each(rec) n
     where n.key not in ('updated_at', 'live_checked_at', 'last_lat', 'last_lng', 'last_accuracy', 'last_seen_at')
       and n.value is distinct from oldrec -> n.key;
    if changes is null then return new; end if;
  end if;
  select coalesce(full_name, email) into actor from public.profiles where id = auth.uid();
  insert into public.activity_log (actor_id, actor_name, entity, entity_id, action, summary, changed)
  values (auth.uid(), actor, tg_table_name,
          coalesce(rec ->> 'id', rec ->> 'dignitary_id', rec ->> 'email'),
          lower(tg_op), label, changes);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['allowed_emails','places','dignitaries','dignitary_contacts','stays','flights','vehicles','transfers','tasks','app_settings']
  loop
    execute format('create trigger %I_log after insert or update or delete on public.%I for each row execute function public.log_activity()', t, t);
  end loop;
end $$;

-- ---------- In-app notifications ------------------------------------
create or replace function public.notify_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is not null
     and new.assignee_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    insert into public.notifications (user_id, title, body, link)
    values (new.assignee_id, 'New task assigned to you', new.title, '/tasks/' || new.id);
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status
     and new.created_by is not null and new.created_by is distinct from auth.uid()
     and new.created_by is distinct from new.assignee_id then
    insert into public.notifications (user_id, title, body, link)
    values (new.created_by, 'Task is now ' || replace(new.status::text, '_', ' '), new.title, '/tasks/' || new.id);
  end if;
  return new;
end $$;

create trigger tasks_notify after insert or update on public.tasks
  for each row execute function public.notify_task();

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  select id, title, assignee_id, created_by into t from public.tasks where id = new.task_id;
  insert into public.notifications (user_id, title, body, link)
  select distinct u, 'New comment on: ' || t.title, left(new.body, 140), '/tasks/' || t.id
  from unnest(array[t.assignee_id, t.created_by]) as u
  where u is not null and u is distinct from new.author_id;
  return new;
end $$;

create trigger comments_notify after insert on public.task_comments
  for each row execute function public.notify_comment();

create or replace function public.notify_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare dname text;
begin
  if new.escort_id is not null and new.escort_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.escort_id is distinct from old.escort_id) then
    select full_name into dname from public.dignitaries where id = new.dignitary_id;
    insert into public.notifications (user_id, title, body, link)
    values (new.escort_id, 'You are escorting a ' || new.kind::text, dname, '/transfers/' || new.id);
  end if;
  return new;
end $$;

create trigger transfers_notify after insert or update on public.transfers
  for each row execute function public.notify_transfer();

-- ---------- Row Level Security --------------------------------------
alter table public.allowed_emails     enable row level security;
alter table public.profiles           enable row level security;
alter table public.places             enable row level security;
alter table public.app_settings       enable row level security;
alter table public.routes             enable row level security;
alter table public.dignitaries        enable row level security;
alter table public.dignitary_contacts enable row level security;
alter table public.stays              enable row level security;
alter table public.flights            enable row level security;
alter table public.vehicles           enable row level security;
alter table public.transfers          enable row level security;
alter table public.tasks              enable row level security;
alter table public.task_comments      enable row level security;
alter table public.notifications      enable row level security;
alter table public.activity_log       enable row level security;

-- Invite list: admins manage, coordinators can view
create policy "invite read"  on public.allowed_emails for select using (public.is_manager());
create policy "invite write" on public.allowed_emails for all using (public.is_admin()) with check (public.is_admin());

-- Profiles: every member can see the team; you edit yourself, admins edit anyone
create policy "profiles read"       on public.profiles for select using (public.is_member() or id = auth.uid());
create policy "profiles update own" on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Shared operational data: members read, coordinators/admins write
do $$
declare t text;
begin
  foreach t in array array['places','routes','dignitaries','stays','flights','vehicles']
  loop
    execute format('create policy "%s read"  on public.%I for select using (public.is_member())', t, t);
    execute format('create policy "%s write" on public.%I for all using (public.is_manager()) with check (public.is_manager())', t, t);
  end loop;
end $$;

-- Any member may cache a computed route
create policy "routes insert member" on public.routes for insert with check (public.is_member());
create policy "routes update member" on public.routes for update using (public.is_member()) with check (public.is_member());

-- Settings: members read, admins write
create policy "settings read"  on public.app_settings for select using (public.is_member());
create policy "settings write" on public.app_settings for update using (public.is_admin()) with check (public.is_admin());

-- Dignitary contacts: coordinators/admins, the liaison, and escorts of that guest
create policy "contacts read" on public.dignitary_contacts for select using (
  public.is_manager()
  or exists (select 1 from public.dignitaries d where d.id = dignitary_id and d.liaison_id = auth.uid())
  or exists (select 1 from public.transfers tr where tr.dignitary_id = dignitary_contacts.dignitary_id and tr.escort_id = auth.uid())
);
create policy "contacts write" on public.dignitary_contacts for all using (public.is_manager()) with check (public.is_manager());

-- Transfers: members read, managers write, the escort may update (status)
create policy "transfers read"   on public.transfers for select using (public.is_member());
create policy "transfers write"  on public.transfers for all using (public.is_manager()) with check (public.is_manager());
create policy "transfers escort" on public.transfers for update using (escort_id = auth.uid() and public.is_member())
  with check (escort_id = auth.uid());

-- Any member may refresh a flight's live status and re-time the linked transfers
-- (only these columns, through these two functions).
create or replace function public.set_flight_live(
  p_id uuid, p_status text, p_est_dep timestamptz, p_est_arr timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Not allowed'; end if;
  update public.flights
     set live_status = p_status,
         estimated_dep = coalesce(p_est_dep, estimated_dep),
         estimated_arr = coalesce(p_est_arr, estimated_arr),
         live_checked_at = now()
   where id = p_id;
end $$;

create or replace function public.set_transfer_schedule(
  p_id uuid, p_pickup timestamptz, p_dispatch timestamptz, p_reach timestamptz,
  p_travel_min int, p_km numeric
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Not allowed'; end if;
  update public.transfers
     set pickup_at = p_pickup, dispatch_at = p_dispatch, reach_by = p_reach,
         travel_min = p_travel_min, distance_km = p_km
   where id = p_id and auto_schedule;
end $$;

-- Tasks: members read all; managers write; assignee may update their own task
create policy "tasks read"     on public.tasks for select using (public.is_member());
create policy "tasks manage"   on public.tasks for all using (public.is_manager()) with check (public.is_manager());
create policy "tasks assignee" on public.tasks for update using (assignee_id = auth.uid() and public.is_member())
  with check (assignee_id = auth.uid());

create policy "comments read"   on public.task_comments for select using (public.is_member());
create policy "comments insert" on public.task_comments for insert with check (public.is_member() and author_id = auth.uid());
create policy "comments delete" on public.task_comments for delete using (author_id = auth.uid() or public.is_admin());

create policy "notifications own" on public.notifications for select using (user_id = auth.uid());
create policy "notifications mark" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications del" on public.notifications for delete using (user_id = auth.uid());

create policy "activity read" on public.activity_log for select using (public.is_manager());

-- ---------- Private storage for tickets ------------------------------
insert into storage.buckets (id, name, public) values ('tickets', 'tickets', false)
on conflict (id) do nothing;

create policy "tickets read"   on storage.objects for select using (bucket_id = 'tickets' and public.is_member());
create policy "tickets insert" on storage.objects for insert with check (bucket_id = 'tickets' and public.is_manager());
create policy "tickets update" on storage.objects for update using (bucket_id = 'tickets' and public.is_manager());
create policy "tickets delete" on storage.objects for delete using (bucket_id = 'tickets' and public.is_manager());

-- ---------- Starter places (edit or add more in the app) --------------
-- Coordinates are approximate; check them in the app and adjust if needed.
insert into public.places (name, kind, code, address, lat, lng) values
  ('Jolly Grant Airport, Dehradun',         'airport', 'DED', 'Jolly Grant, Dehradun, Uttarakhand',  30.1897, 78.1803),
  ('Indira Gandhi International Airport T3', 'airport', 'DEL', 'Terminal 3, IGI Airport, New Delhi',   28.5555, 77.0870),
  ('Indira Gandhi International Airport T1', 'airport', 'DEL', 'Terminal 1, IGI Airport, New Delhi',   28.5665, 77.1210),
  ('Haridwar Junction Railway Station',      'station', 'HW',  'Haridwar, Uttarakhand',               29.9475, 78.1600),
  ('Roorkee Railway Station',                'station', 'RK',  'Roorkee, Uttarakhand',                29.8615, 77.8915),
  ('IIT Roorkee (Main Building)',            'campus',  'IITR','IIT Roorkee, Roorkee, Uttarakhand',   29.8649, 77.8966);

-- ---------- E-buggies (campus shuttles) ------------------------------
create table if not exists public.buggy_routes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  color      text not null default '#2563eb',
  stops      uuid[] not null default '{}',  -- ordered place ids
  geometry   jsonb,                          -- [[lat, lng], …] along the paths, from OpenStreetMap
  km         numeric(6, 2),
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.buggies (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  driver_name   text,
  driver_phone  text,
  seats         int,
  status        text not null default 'available' check (status in ('available', 'busy', 'off')),
  route_id      uuid references public.buggy_routes (id) on delete set null,
  notes         text,
  last_lat      double precision,
  last_lng      double precision,
  last_accuracy double precision,
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Secret tracking link per buggy (only coordinators/admins can read it).
create table if not exists public.buggy_tokens (
  buggy_id uuid primary key references public.buggies (id) on delete cascade,
  token    text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create or replace function public.buggy_create_token() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.buggy_tokens (buggy_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists buggies_token on public.buggies;
create trigger buggies_token after insert on public.buggies
  for each row execute function public.buggy_create_token();

alter table public.app_settings
  add column if not exists buggy_incharge_id uuid references public.profiles (id) on delete set null;

drop trigger if exists buggies_touch on public.buggies;
create trigger buggies_touch before update on public.buggies for each row execute function public.touch_updated_at();
drop trigger if exists buggy_routes_touch on public.buggy_routes;
create trigger buggy_routes_touch before update on public.buggy_routes for each row execute function public.touch_updated_at();
drop trigger if exists buggies_log on public.buggies;
create trigger buggies_log after insert or update or delete on public.buggies for each row execute function public.log_activity();
drop trigger if exists buggy_routes_log on public.buggy_routes;
create trigger buggy_routes_log after insert or update or delete on public.buggy_routes for each row execute function public.log_activity();

alter table public.buggies      enable row level security;
alter table public.buggy_routes enable row level security;
alter table public.buggy_tokens enable row level security;

drop policy if exists "buggies read" on public.buggies;
drop policy if exists "buggies write" on public.buggies;
drop policy if exists "buggy_routes read" on public.buggy_routes;
drop policy if exists "buggy_routes write" on public.buggy_routes;
drop policy if exists "buggy_tokens manage" on public.buggy_tokens;
create policy "buggies read"       on public.buggies      for select using (public.is_member());
create policy "buggies write"      on public.buggies      for all using (public.is_manager()) with check (public.is_manager());
create policy "buggy_routes read"  on public.buggy_routes for select using (public.is_member());
create policy "buggy_routes write" on public.buggy_routes for all using (public.is_manager()) with check (public.is_manager());
create policy "buggy_tokens manage" on public.buggy_tokens for all using (public.is_manager()) with check (public.is_manager());

-- Drivers are not logged in: their phone proves itself with the secret token.
create or replace function public.report_buggy_location(
  p_token text, p_lat double precision default null, p_lng double precision default null,
  p_accuracy double precision default null, p_status text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare bname text;
begin
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng is null or p_lng not between -180 and 180) then
    raise exception 'BAD_LOCATION';
  end if;
  update public.buggies b
     set last_lat      = coalesce(p_lat, b.last_lat),
         last_lng      = coalesce(p_lng, b.last_lng),
         last_accuracy = case when p_lat is null then b.last_accuracy else p_accuracy end,
         last_seen_at  = case when p_lat is null then b.last_seen_at else now() end,
         status        = case when p_status in ('available', 'busy', 'off') then p_status else b.status end
    from public.buggy_tokens t
   where t.token = p_token and t.buggy_id = b.id
  returning b.name into bname;
  if bname is null then raise exception 'INVALID_TRACKING_LINK'; end if;
  return bname;
end $$;

create or replace function public.buggy_for_token(p_token text)
returns table (name text, driver_name text, status text)
language sql stable security definer set search_path = '' as $$
  select b.name, b.driver_name, b.status
    from public.buggies b join public.buggy_tokens t on t.buggy_id = b.id
   where t.token = p_token
$$;

grant select, insert, update, delete on public.buggies, public.buggy_routes, public.buggy_tokens to authenticated;
grant execute on function public.report_buggy_location(text, double precision, double precision, double precision, text) to anon, authenticated;
grant execute on function public.buggy_for_token(text) to anon, authenticated;
grant execute on function public.buggy_create_token() to authenticated;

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

-- ---------- Events (Ganga Aarti visit, banquet, ...) for guest itineraries ----------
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

-- ---------- Cab vendors (migration 007) -----------------------------
create table if not exists public.cab_vendors (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,      -- agency / company
  contact_name  text,               -- the person who handles our bookings
  phone         text,
  alt_phone     text,               -- control room / night number
  email         text,
  notes         text,               -- rates, billing, what was agreed
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.vehicles  add column if not exists vendor_id uuid references public.cab_vendors (id) on delete set null;
alter table public.transfers add column if not exists vendor_id uuid references public.cab_vendors (id) on delete set null;

drop trigger if exists cab_vendors_touch on public.cab_vendors;
create trigger cab_vendors_touch before update on public.cab_vendors for each row execute function public.touch_updated_at();
drop trigger if exists cab_vendors_log on public.cab_vendors;
create trigger cab_vendors_log after insert or update or delete on public.cab_vendors for each row execute function public.log_activity();

alter table public.cab_vendors enable row level security;
drop policy if exists "cab_vendors read" on public.cab_vendors;
drop policy if exists "cab_vendors write" on public.cab_vendors;
create policy "cab_vendors read"  on public.cab_vendors for select using (public.is_member());
create policy "cab_vendors write" on public.cab_vendors for all using (public.is_manager()) with check (public.is_manager());

grant select, insert, update, delete on public.cab_vendors to authenticated;

-- ---------- Itinerary contacts (migration 008) ----------------------
alter table public.app_settings
  add column if not exists itinerary_contacts jsonb not null
  default '[{"role": "Student volunteer", "name": "", "phone": ""}, {"role": "Faculty coordinator", "name": "", "phone": ""}]'::jsonb;

-- ---------- Faculty contact per attendee (migration 009) ------------
alter table public.dignitaries add column if not exists faculty_name  text;
alter table public.dignitaries add column if not exists faculty_phone text;

-- ---------- Bus vendor on group trips (migration 013) ---------------
alter table public.group_trips
  add column if not exists vendor_id uuid references public.cab_vendors (id) on delete set null;

-- ---------- Team members without sign-up (migration 012) ----------
create or replace function public.add_team_member(
  p_name  text,
  p_phone text default null,
  p_email text default null,
  p_role  public.app_role default 'volunteer'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := gen_random_uuid();
  nm  text := nullif(trim(p_name), '');
  em  text := lower(nullif(trim(p_email), ''));
begin
  if not public.is_admin() then
    raise exception 'Only admins can add team members';
  end if;
  if nm is null then
    raise exception 'Name is required';
  end if;
  if em is null then
    em := 'member-' || replace(uid::text, '-', '') || '@no-login.invalid';
  end if;
  if exists (select 1 from auth.users where lower(email) = em) then
    raise exception 'ALREADY_MEMBER: % is already on the team', em;
  end if;

  insert into public.allowed_emails (email, role, full_name) values (em, p_role, nm)
  on conflict (email) do update set role = excluded.role, full_name = excluded.full_name;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, '', now(),
          '{"provider": "email", "providers": ["email"]}'::jsonb, jsonb_build_object('full_name', nm), now(), now(),
          '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now());

  -- the auth.users trigger has created the profile from the invite list
  update public.profiles set full_name = nm, phone = nullif(trim(p_phone), '') where id = uid;
  return uid;
end $$;

revoke execute on function public.add_team_member(text, text, text, public.app_role) from public, anon;
grant execute on function public.add_team_member(text, text, text, public.app_role) to authenticated;

-- ---------- API access (grants) ---------------------------------------
-- Needed when "Grant API access to new tables automatically" is OFF in Supabase.
-- Signed-in users get table access; row level security above decides which rows.
-- Logged-out visitors (anon) get nothing except the keep-alive read of app_settings,
-- which RLS still answers with zero rows.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant select on public.app_settings to anon;
