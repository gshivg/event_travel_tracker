-- =====================================================================
-- Migration 008: Contacts printed on every guest itinerary
-- (e.g. student volunteer and faculty coordinator). Filled in on Settings.
-- Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

alter table public.app_settings
  add column if not exists itinerary_contacts jsonb not null
  default '[{"role": "Student volunteer", "name": "", "phone": ""}, {"role": "Faculty coordinator", "name": "", "phone": ""}]'::jsonb;

-- Make the API see the new column straight away.
notify pgrst, 'reload schema';
