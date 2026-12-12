-- requires: supabase-platform (pg_cron, pg_net, vault); skipped by scripts/test-db.sh
-- Pushes go out right away: each new notification row pokes send-push (one call per statement).
-- A cron every minute picks up anything a failed call left behind. Uses the Vault secrets from 20261211000002_cron.sql.
create function public.poke_send_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 10000);
  return null;
exception when others then
  raise warning 'send-push poke failed: %', sqlerrm;
  return null;
end $$;
create trigger notifications_poke after insert on public.notifications
  for each statement execute function public.poke_send_push();

select cron.schedule('send-push', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
$$);
