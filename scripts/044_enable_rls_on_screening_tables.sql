-- Switches row-level security ON for five tables whose access rules were written in migration 001
-- but never took effect: 001 only ran "enable row level security" for three other tables.
-- Without it, the rules below are ignored and any signed-in account can read and change every
-- row through the public API:
--   assessments, assessment_results, assessment_responses, appointments, notifications
--
-- Safe to run more than once, and safe if it is already on (for example, switched on by hand in
-- the Supabase dashboard). No data changes. The app keeps working: people read and write their
-- own rows through the existing "..._own" rules, and answers and results are written by the
-- server with the service role, which is not subject to these rules.
--
-- CHECK BEFORE RUNNING, to learn whether the live database was exposed (f = it was open):
--   select relname, relrowsecurity from pg_class
--    where relnamespace = 'public'::regnamespace
--      and relname in ('assessments','assessment_results','assessment_responses','appointments','notifications');

alter table public.assessments enable row level security;
alter table public.assessment_results enable row level security;
alter table public.assessment_responses enable row level security;
alter table public.appointments enable row level security;
alter table public.notifications enable row level security;

-- CHECK AFTER RUNNING: this must return no rows (every table in public has row-level security on).
--   select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
