-- 010: a car can be saved before the vendor sends its number.
-- The number stays unique when it is given (several cars may have none yet).
alter table public.vehicles alter column reg_number drop not null;

notify pgrst, 'reload schema';
