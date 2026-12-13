-- 012: admins can add a team member who never signs up (name + phone, email optional).
-- The person gets a normal profile, so they can be an escort, task assignee or in-charge
-- and have a duty sheet. Without an email a placeholder ...@no-login.invalid is used,
-- which can never receive a sign-in code. With a real email they can still sign in later.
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

notify pgrst, 'reload schema';
