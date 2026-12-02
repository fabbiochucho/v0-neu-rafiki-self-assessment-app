-- 035: Feedback under AI answers, the hooks for level 3 (comprehension) and level 4 (outcome) testing
-- (verified answers spec 3.6). Two questions: "Was this clear?" and "What will you do next?".
-- A row holds no account id and no question text, so it can't be tied back to a person or a question.
-- The optional free-text line is cleared after 3 months by /api/cron/purge-accounts.
-- Server only (service role): RLS is on with no policies, and anon/authenticated have no grants.
-- Safe to run twice.

create table if not exists public.kb_feedback (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('web', 'companion')),
  reply_kind text not null check (reply_kind in ('approved', 'general', 'no_answer')),
  language text not null default 'en' check (language in ('en', 'fr', 'pt', 'sw', 'ar')),
  source_keys text[] not null default '{}' check (cardinality(source_keys) <= 10),
  was_clear boolean,
  next_step text check (next_step in ('book_appointment', 'talk_school', 'talk_family', 'read_more', 'nothing', 'other')),
  next_step_other text check (char_length(next_step_other) <= 300),
  created_at timestamptz not null default now(),
  check (was_clear is not null or next_step is not null)
);
create index if not exists kb_feedback_created on public.kb_feedback (created_at desc);
alter table public.kb_feedback enable row level security;
revoke all on public.kb_feedback from anon, authenticated;
