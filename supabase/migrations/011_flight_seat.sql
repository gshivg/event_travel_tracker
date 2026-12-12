-- 011: seat number on each flight (shown on the flight, the itinerary and the flights PDF).
alter table public.flights add column if not exists seat text;

notify pgrst, 'reload schema';
