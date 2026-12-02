-- Group reports for organisations (spec: neurafiki/specs/2026-12-02-organisation-group-reports-design.md
-- in the private repo). A member may choose, per screening, to share a summary with an
-- organisation they belong to. The organisation only ever sees monthly rounded totals.
--
-- Numbered 039: 033-035 are taken by open pull requests. Safe to run twice.

-- 1. Kind of organisation, set by staff. Reports are offered to schools and clinics only.
alter table public.organizations
  add column if not exists org_type text check (org_type in ('school', 'clinic', 'employer', 'other'));

-- 2. What a member has chosen to share: one row per area of one screening.
--    Rows are written only by the server (service role) after it checks ownership,
--    membership and that reports are on, and it copies the level from the results
--    itself. So there is no insert or update policy.
create table if not exists public.organization_result_shares (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.user_profiles (id) on delete cascade,
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  domain_name text not null,
  risk_level text not null check (risk_level in ('low', 'moderate', 'high')),
  consent_version text not null,
  consent_text text not null,
  shared_at timestamptz not null default now(),
  unique (organization_id, assessment_id, domain_name)
);
create index if not exists organization_result_shares_org on public.organization_result_shares (organization_id);
create index if not exists organization_result_shares_user on public.organization_result_shares (user_id);

alter table public.organization_result_shares enable row level security;
revoke all on public.organization_result_shares from anon;

-- A person sees and can withdraw their own shares. Nobody else can read this table:
-- there is deliberately no policy for organisation admins.
drop policy if exists "organization_result_shares_select_own" on public.organization_result_shares;
create policy "organization_result_shares_select_own" on public.organization_result_shares
  for select using (user_id = auth.uid());
drop policy if exists "organization_result_shares_delete_own" on public.organization_result_shares;
create policy "organization_result_shares_delete_own" on public.organization_result_shares
  for delete using (user_id = auth.uid());

-- Leaving (or being removed from) an organisation ends the sharing.
create or replace function public.organization_member_left_remove_shares()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.organization_result_shares
   where organization_id = old.organization_id and user_id = old.user_id;
  return old;
end;
$$;
drop trigger if exists organization_member_left_remove_shares on public.organization_members;
create trigger organization_member_left_remove_shares
  after delete on public.organization_members
  for each row execute function public.organization_member_left_remove_shares();

-- 3. The monthly totals an organisation sees. Written only by the monthly job (service role).
create table if not exists public.organization_report_snapshots (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period date not null, -- first day of the month the totals were taken
  domain_name text not null,
  people integer not null check (people >= 0),
  low integer not null check (low >= 0),
  moderate integer not null check (moderate >= 0),
  high integer not null check (high >= 0),
  created_at timestamptz not null default now(),
  primary key (organization_id, period, domain_name)
);
alter table public.organization_report_snapshots enable row level security;
revoke all on public.organization_report_snapshots from anon;

drop policy if exists "organization_report_snapshots_select_admin" on public.organization_report_snapshots;
create policy "organization_report_snapshots_select_admin" on public.organization_report_snapshots
  for select using (
    organization_id in (
      select organization_id from public.organization_members where user_id = auth.uid() and role = 'admin'
    )
  );

-- 4. The switch. Off for everyone; staff turn it on for one organisation at a time on /staff/features.
insert into public.feature_controls (key, description, enabled, rollout_percent, updated_by) values
  ('org.reports', 'Group reports for an organisation (switch on per organisation ID; schools and clinics only)', false, 0, 'migration 039')
on conflict (key) do nothing;
