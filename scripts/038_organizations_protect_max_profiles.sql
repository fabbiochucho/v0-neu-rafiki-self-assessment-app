-- An organisation admin may rename their organisation, but must not be able to
-- raise its own profile limit: like subscription_tier (020), max_profiles may
-- only be changed with the service role (staff). Replaces 020's function so the
-- existing trigger covers both columns. Safe to run twice.

create or replace function public.organizations_prevent_tier_selfgrant()
returns trigger
language plpgsql
as $$
begin
  if (new.subscription_tier is distinct from old.subscription_tier
      or new.max_profiles is distinct from old.max_profiles)
    and current_setting('request.jwt.claims', true) is not null
    and (current_setting('request.jwt.claims', true)::jsonb ->> 'role') <> 'service_role'
  then
    raise exception 'The plan and profile limit of an organisation can only be changed by NeuRafiki, not updated directly.';
  end if;

  return new;
end;
$$;
