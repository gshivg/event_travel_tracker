-- =====================================================================
-- Migration 002: "who arranges travel / stay" for each attendee.
-- Run ONCE in Supabase → SQL Editor on a project that already has schema.sql.
-- Safe to run twice.
-- =====================================================================

alter table public.dignitaries
  add column if not exists manage_travel boolean not null default false,
  add column if not exists manage_stay   boolean not null default false;

-- Existing entries: ticked if the team has already entered something for them.
update public.dignitaries d
   set manage_travel = exists (select 1 from public.flights f where f.dignitary_id = d.id)
                    or exists (select 1 from public.transfers t where t.dignitary_id = d.id and t.status <> 'cancelled'),
       manage_stay   = exists (select 1 from public.stays s where s.dignitary_id = d.id and s.status <> 'cancelled');

-- Show the result
select full_name, manage_travel, manage_stay from public.dignitaries order by full_name;

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
