-- Runs after the end-to-end tests in .github/workflows/e2e.yml, on the local test stack only:
-- rotates the key over the answers and results those tests just saved through the real app.
--   psql -v ON_ERROR_STOP=1 -v old=<test key> -f tests/sql/rotate_key_live_check.sql
\set new 'e2e-rotated-key-not-a-real-key-0002'
select set_config('e2e.old', :'old', false), set_config('e2e.new', :'new', false) \gset
do $$
declare
  old text := current_setting('e2e.old');
  new text := current_setting('e2e.new');
  c record;
begin
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses = 0 and c.results = 0, 'the app key should read everything the tests saved';
  select * into c from public.rotate_assessment_encryption_key(old, new);
  assert c.responses > 0 and c.results > 0, format('expected saved answers and results to rotate, got %s and %s', c.responses, c.results);
  select * into c from public.count_unreadable_with_key(new);
  assert c.responses = 0 and c.results = 0, 'the new key should read everything';
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses > 0, 'the old key should no longer read the answers';
end $$;
select 'rotate_key_live_check: ok' as result;
