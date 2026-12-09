-- =====================================================================
-- Migration 003: E-buggies (campus shuttles), routes and live tracking.
-- Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

alter type public.place_kind add value if not exists 'hostel';
alter type public.place_kind add value if not exists 'venue';

-- Activity log: don't record every GPS ping.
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

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
