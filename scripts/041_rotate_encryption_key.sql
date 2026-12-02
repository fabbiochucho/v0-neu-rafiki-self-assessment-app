-- Replacing ASSESSMENT_ENCRYPTION_KEY (for example after a leak). Safe to run twice.
-- How and when to use these: docs/BACKUP_AND_RECOVERY.md, "If the encryption key leaks".
-- Checked by tests/sql/rotate_key_check.sql.

-- Re-encrypts every screening answer and every result's next-step text from the old key to
-- the new one, in one transaction: a wrong old key, or any row that can't be read, raises an
-- error and nothing is changed. Both tables are locked while it runs so no answer can be
-- saved under the old key halfway through.
-- ponytail: one UPDATE per table, so it holds the lock for the whole run. Fine for tens of
-- thousands of rows; rotate in batches with a key-version column if the tables get much bigger.
create or replace function public.rotate_assessment_encryption_key(p_old_key text, p_new_key text)
returns table (responses bigint, results bigint)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_new_key is null or length(p_new_key) < 32 then
    raise exception 'The new key must be at least 32 characters.';
  end if;
  if p_new_key = p_old_key then
    raise exception 'The new key is the same as the old key.';
  end if;

  lock table public.assessment_responses, public.assessment_results in exclusive mode;

  update public.assessment_responses
    set response_value = pgp_sym_encrypt(pgp_sym_decrypt(response_value, p_old_key), p_new_key)
    where response_value is not null;
  get diagnostics responses = row_count;

  update public.assessment_results
    set recommendations = pgp_sym_encrypt(pgp_sym_decrypt(recommendations, p_old_key), p_new_key)
    where recommendations is not null;
  get diagnostics results = row_count;

  return next;
end;
$$;

-- How many encrypted values a key can NOT read. 0 and 0 means the key reads everything.
-- Use it before a rotation (is this really the current key?), after one, and in a restore test.
create or replace function public.count_unreadable_with_key(p_key text)
returns table (responses bigint, results bigint)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
begin
  responses := 0;
  results := 0;
  for r in select response_value as v from public.assessment_responses where response_value is not null loop
    begin
      perform pgp_sym_decrypt(r.v, p_key);
    exception when others then
      responses := responses + 1;
    end;
  end loop;
  for r in select recommendations as v from public.assessment_results where recommendations is not null loop
    begin
      perform pgp_sym_decrypt(r.v, p_key);
    exception when others then
      results := results + 1;
    end;
  end loop;
  return next;
end;
$$;

revoke all on function public.rotate_assessment_encryption_key(text, text) from public, anon, authenticated;
revoke all on function public.count_unreadable_with_key(text) from public, anon, authenticated;
grant execute on function public.rotate_assessment_encryption_key(text, text) to service_role;
grant execute on function public.count_unreadable_with_key(text) to service_role;
