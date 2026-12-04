-- AGENTS.md: every table has RLS. Fails if any table in public has row-level security off.
do $$
declare open_tables text;
begin
  select string_agg(relname, ', ' order by relname) into open_tables
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;
  if open_tables is not null then
    raise exception 'Row-level security is OFF on: %', open_tables;
  end if;
end $$;
