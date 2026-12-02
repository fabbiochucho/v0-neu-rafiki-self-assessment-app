-- Check for scripts/041_rotate_encryption_key.sql. THROWAWAY DATABASE ONLY: it creates
-- stand-in tables in public. Run:
--   psql -v ON_ERROR_STOP=1 -d <scratch db> -f tests/sql/rotate_key_check.sql
-- It prints "rotate_key_check: ok" at the end, or stops at the first failed check.
create extension if not exists pgcrypto;
do $$ begin
  create role anon; exception when duplicate_object then null; end $$;
do $$ begin
  create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin
  create role service_role; exception when duplicate_object then null; end $$;
create table public.assessment_responses (id serial primary key, response_value bytea);
create table public.assessment_results (id serial primary key, recommendations bytea);
\ir ../../scripts/041_rotate_encryption_key.sql

\set old 'old-key-old-key-old-key-old-key-0001'
\set new 'new-key-new-key-new-key-new-key-0002'
insert into public.assessment_responses (response_value)
  select pgp_sym_encrypt('answer ' || g, :'old') from generate_series(1, 50) g;
insert into public.assessment_responses (response_value) values (null);
insert into public.assessment_results (recommendations)
  select pgp_sym_encrypt('next step ' || g, :'old') from generate_series(1, 20) g;

do $$
declare
  old text := 'old-key-old-key-old-key-old-key-0001';
  new text := 'new-key-new-key-new-key-new-key-0002';
  c record;
  failed boolean;
begin
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses = 0 and c.results = 0, 'old key should read everything before rotation';

  -- A wrong old key changes nothing.
  failed := false;
  begin
    perform public.rotate_assessment_encryption_key('not-the-key', new);
  exception when others then failed := true;
  end;
  assert failed, 'a wrong old key must raise';
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses = 0 and c.results = 0, 'a failed rotation must leave every row readable with the old key';

  -- A short new key and an unchanged key are refused.
  failed := false;
  begin perform public.rotate_assessment_encryption_key(old, 'short'); exception when others then failed := true; end;
  assert failed, 'a short new key must raise';
  failed := false;
  begin perform public.rotate_assessment_encryption_key(old, old); exception when others then failed := true; end;
  assert failed, 'the same key must raise';

  -- One unreadable row stops the whole rotation.
  insert into public.assessment_results (recommendations) values (pgp_sym_encrypt('stray', 'some-other-key'));
  failed := false;
  begin perform public.rotate_assessment_encryption_key(old, new); exception when others then failed := true; end;
  assert failed, 'a row under another key must stop the rotation';
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses = 0 and c.results = 1, 'count_unreadable_with_key should find the stray row';
  delete from public.assessment_results where id = (select max(id) from public.assessment_results);

  -- The real thing.
  select * into c from public.rotate_assessment_encryption_key(old, new);
  assert c.responses = 50 and c.results = 20, format('expected 50 and 20 rows, got %s and %s', c.responses, c.results);
  select * into c from public.count_unreadable_with_key(new);
  assert c.responses = 0 and c.results = 0, 'new key should read everything after rotation';
  select * into c from public.count_unreadable_with_key(old);
  assert c.responses = 50 and c.results = 20, 'old key should read nothing after rotation';
  assert (select pgp_sym_decrypt(response_value, new) from public.assessment_responses where id = 7) = 'answer 7', 'content must survive';
  assert (select count(*) from public.assessment_responses where response_value is null) = 1, 'empty values stay empty';
end $$;
select 'rotate_key_check: ok' as result;
