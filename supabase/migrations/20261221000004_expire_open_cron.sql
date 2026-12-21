-- requires: supabase-platform (pg_cron); skipped by scripts/test-db.sh
select cron.schedule('expire-open-tasks', '*/5 * * * *', $$ select public.expire_open_tasks() $$);
