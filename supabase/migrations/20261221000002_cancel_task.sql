-- The client can take back a task nobody accepted yet. Open tasks hold no money, so nothing to refund.
create function public.cancel_task(p_task uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null or t.client_id is distinct from auth.uid() then
    raise exception 'Doar clientul poate anula task-ul';
  end if;
  if t.status <> 'open' then
    raise exception 'Task-ul nu mai poate fi anulat: a fost acceptat sau e închis.';
  end if;
  update public.tasks set status = 'cancelled' where id = p_task;
end $$;
revoke execute on function public.cancel_task(uuid) from public, anon;
grant execute on function public.cancel_task(uuid) to authenticated;
