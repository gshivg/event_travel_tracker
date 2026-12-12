-- =====================================================================
-- Migration 007: Cab vendors (travel agencies that supply the cars).
-- A trip can be booked with a vendor before the car and driver are known;
-- a car can belong to a vendor. Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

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

-- Turn the old free-text "vendor" on cars into vendor records.
insert into public.cab_vendors (name)
select min(trim(v.vendor)) from public.vehicles v
where coalesce(trim(v.vendor), '') <> ''
  and not exists (select 1 from public.cab_vendors c where lower(c.name) = lower(trim(v.vendor)))
group by lower(trim(v.vendor));
update public.vehicles v set vendor_id = c.id
from public.cab_vendors c
where v.vendor_id is null and coalesce(trim(v.vendor), '') <> '' and lower(c.name) = lower(trim(v.vendor));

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

-- Make the API see the new table and columns straight away.
notify pgrst, 'reload schema';
