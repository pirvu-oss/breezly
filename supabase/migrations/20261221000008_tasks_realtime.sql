-- Live task status on the task screen (accepted, done, ...). Realtime applies the tasks_select RLS policy per subscriber.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks;
  end if;
end $$;
