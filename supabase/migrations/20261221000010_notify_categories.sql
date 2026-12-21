-- Providers pick which categories ping them with "Task nou". NULL = all (the default, so nothing changes for anyone).
alter table public.profiles add column notify_categories text[];
grant update (notify_categories) on public.profiles to authenticated;

create or replace function public.notify_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cat text;
begin
  select name_ro into cat from public.categories where id = new.category_id;
  if new.requested_provider_id is not null then
    perform public.notify(new.requested_provider_id, public.public_name(new.client_id) || ' îți cere ajutorul',
      cat || ' · ' || public.lei_text(new.labor_bani) || '. Ai 2 ore să accepți.', '/task/' || new.id);
    return null;
  end if;
  perform public.notify(p.id, 'Task nou în Sector 3', cat || ' · ' || public.lei_text(new.labor_bani), '/task/' || new.id)
  from public.profiles p
  where p.id_verified and p.payouts_enabled and p.banned_at is null and p.id <> new.client_id
    and (p.notify_categories is null or new.category_id = any (p.notify_categories));
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;
