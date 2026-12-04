-- Organisation invitations: a person becomes a member only after they accept.
-- Before this, an organisation admin could add any existing account by typing its email,
-- without asking the person, and the reply showed whether that email had an account.
--
-- Service role only (RLS on, no rules for browsers): the server reads and writes these rows after
-- checking that the caller is the organisation's admin, or that the invitation is for the
-- signed-in person's own confirmed email.
-- Safe to run more than once. Existing members are not changed.

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 3 and 254),
  role text not null default 'member' check (role in ('admin', 'teacher', 'hr_staff', 'member')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  unique (organization_id, email)
);
create index if not exists organization_invitations_email on public.organization_invitations (email);
alter table public.organization_invitations enable row level security;
revoke all on public.organization_invitations from anon, authenticated;
