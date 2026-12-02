-- An account can hold at most 5 profiles. Until now only the "new profile" page
-- checked this, so a direct insert could go past it. Enforce it in the database.
--
-- Numbered 037: 033-035 are taken by open pull requests, 036 is on main.
-- Safe to run twice. Accounts already over 5 keep their profiles; they just can't add more.

create or replace function public.user_profiles_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Lock the account row so two inserts at the same moment can't both pass the count.
  perform 1 from public.profiles where id = new.user_id for update;
  if (select count(*) from public.user_profiles where user_id = new.user_id) >= 5 then
    raise exception 'You can have up to 5 profiles. Delete one to add another.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists user_profiles_limit on public.user_profiles;

create trigger user_profiles_limit
  before insert on public.user_profiles
  for each row
  execute function public.user_profiles_limit();
