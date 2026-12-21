-- Open tasks nobody took expire 1h after their time, so providers never see (or accept) a task from the past.
-- No money is held on an open task, so this is only a status change plus a note to the client.
-- Scheduled in the next migration.
create function public.expire_open_tasks() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in update public.tasks set status = 'expired'
           where status = 'open' and scheduled_at < now() - interval '1 hour' returning id, client_id loop
    perform public.notify(r.client_id, 'Task expirat', 'Niciun vecin nu a fost liber la ora aleasă. Poți posta din nou.', '/task/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.expire_open_tasks() from public, anon, authenticated;
