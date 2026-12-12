-- =====================================================================
-- Migration 009: A faculty contact for each attendee (besides the student
-- liaison), printed on their itinerary. Run ONCE in Supabase → SQL Editor. Safe to run twice.
-- =====================================================================

alter table public.dignitaries add column if not exists faculty_name  text;
alter table public.dignitaries add column if not exists faculty_phone text;

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
