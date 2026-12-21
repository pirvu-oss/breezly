-- When the provider backs out (cancel-accepted) or a 3DS hold times out, the task goes public again: tell the client.
create function public.notify_task_reopened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.client_id, 'Task-ul e din nou public',
    'Nimic nu e blocat pe card. Alți vecini îl pot accepta acum.', '/task/' || new.id);
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;
  return null;
end $$;
create trigger tasks_notify_reopened after update of status on public.tasks for each row
  when (new.status = 'open' and old.status in ('accepted', 'needs_client_auth'))
  execute function public.notify_task_reopened();
