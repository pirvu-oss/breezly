-- requires: supabase-platform (pg_cron, pg_net, vault); skipped by scripts/test-db.sh
-- Every 5 minutes: release receipts (30 min) and labour (48h), reopen unconfirmed 3DS holds (2h),
-- expire stale holds (6.5 days). Needs two Vault secrets, set once per project (see README):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the CRON_SECRET function secret>', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('release-due', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/release-due',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$$);
