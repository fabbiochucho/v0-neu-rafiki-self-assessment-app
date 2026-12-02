-- Group reports: two protections from the impact assessment (neurafiki/DPIA_ORG_GROUP_REPORTS.md).
-- Safe to run twice. Until this is applied, the monthly job fails closed and no new totals are made.

-- 1. The organisation's admin must accept the group report terms (lib/org-reports.ts,
--    ORG_REPORT_TERMS) before members can share or totals are made.
alter table public.organizations
  add column if not exists reports_terms_accepted_at timestamptz,
  add column if not exists reports_terms_accepted_by uuid references auth.users (id) on delete set null,
  add column if not exists reports_terms_version text;

-- 2. The true counts behind the totals last shown, so new totals are shown only once the
--    number of people sharing has moved by at least 5. Otherwise comparing two months could
--    show one person's level. Service role only: RLS is on and there are no policies, so
--    neither members nor organisation admins can read the unrounded numbers.
create table if not exists public.organization_report_baselines (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  domain_name text not null,
  low integer not null check (low >= 0),
  moderate integer not null check (moderate >= 0),
  high integer not null check (high >= 0),
  updated_at timestamptz not null default now(),
  primary key (organization_id, domain_name)
);
alter table public.organization_report_baselines enable row level security;
revoke all on public.organization_report_baselines from anon, authenticated;
