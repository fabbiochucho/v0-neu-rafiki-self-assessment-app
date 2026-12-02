-- 033: Telegram channel for Ask (verified answers spec 3.4). Questions and answers only, never screenings.
-- A person links a chat from their Account page with a one-time code. Both tables are read and written
-- only by the server (service role): RLS is on with no policies, and anon/authenticated have no grants,
-- so nobody can point their account at a chat, or read someone else's, from the browser.
-- Safe to run twice.

create table if not exists public.telegram_links (
  chat_id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index if not exists telegram_links_user on public.telegram_links (user_id);
alter table public.telegram_links enable row level security;
revoke all on public.telegram_links from anon, authenticated;

-- One-time codes, stored hashed, valid for 10 minutes.
create table if not exists public.telegram_link_codes (
  code_hash text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists telegram_link_codes_user on public.telegram_link_codes (user_id);
alter table public.telegram_link_codes enable row level security;
revoke all on public.telegram_link_codes from anon, authenticated;
