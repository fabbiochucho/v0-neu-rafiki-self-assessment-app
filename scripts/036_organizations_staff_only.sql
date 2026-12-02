-- Organisations are created by NeuRafiki staff only (the staff panel, /staff/users,
-- uses the service role and writes the audit log). Remove the rule from
-- 004_expand_institutional_schema.sql that let any signed-in person insert an
-- organisation with themselves as admin.
--
-- Numbered 036 because 033-035 are taken by open pull requests. Safe to run twice.

drop policy if exists "Users can insert organizations they admin" on public.organizations;
