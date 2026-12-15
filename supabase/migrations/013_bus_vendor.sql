-- 013: a cab vendor can also supply the buses for a group trip.
-- The trip then shows on that vendor's duty sheet, flagged until the buses are added.
alter table public.group_trips
  add column if not exists vendor_id uuid references public.cab_vendors (id) on delete set null;

notify pgrst, 'reload schema';
