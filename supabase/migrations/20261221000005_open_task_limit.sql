-- Anti-spam: at most 10 open tasks per client at a time (a real neighbour rarely needs more).
-- Only for inserts from the app (role authenticated); the service role and admin SQL are not limited.
create function public.limit_open_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() = 'authenticated' and (select count(*) from public.tasks where client_id = new.client_id and status in ('open', 'needs_client_auth')) >= 10 then
    raise exception 'Ai deja 10 task-uri deschise. Anulează unul sau așteaptă să fie acceptat.';
  end if;
  return new;
end $$;
create trigger tasks_limit_open before insert on public.tasks for each row execute function public.limit_open_tasks();
