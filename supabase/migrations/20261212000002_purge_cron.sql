-- requires: supabase-platform (pg_cron); skipped by scripts/test-db.sh
-- Daily 03:00 UTC: finish account deletions requested more than 14 days ago.
select cron.schedule('purge-deleted-accounts', '0 3 * * *', $$ select public.purge_deleted_accounts() $$);
