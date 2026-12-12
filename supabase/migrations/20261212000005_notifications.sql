-- Triggers here never raise: a lost push is better than a blocked payment update.
-- Push notifications: device tokens + an outbox that triggers fill and the send-push function drains.

create table public.push_tokens (
  token text primary key check (token like 'ExponentPushToken[%' or token like 'ExpoPushToken[%'),
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table public.notifications (
  id bigserial primary key,
  user_id uuid not null references public.profiles on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_unsent_idx on public.notifications (id) where sent_at is null;
create index notifications_user_idx on public.notifications (user_id, id desc);

revoke all on public.push_tokens, public.notifications from anon, authenticated;
grant select, insert, delete on public.push_tokens to authenticated;
grant select on public.notifications to authenticated;
grant all on public.push_tokens, public.notifications to service_role;
grant usage on sequence public.notifications_id_seq to service_role;
alter table public.push_tokens enable row level security;
alter table public.notifications enable row level security;
-- A token moves to whoever signs in on that phone last: upsert deletes + inserts via the RPC below.
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());

-- One phone, one owner: a token registered by a new account is taken from the old one.
create function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Neautentificat'; end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
    on conflict (token) do update set user_id = excluded.user_id, created_at = now();
end $$;
revoke execute on function public.register_push_token(text) from public, anon;
grant execute on function public.register_push_token(text) to authenticated;

create function public.notify(p_user uuid, p_title text, p_body text, p_url text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, body, data)
  select p_user, p_title, p_body, jsonb_build_object('url', p_url)
  from public.profiles where id = p_user and deletion_requested_at is null and p_title is not null and p_body is not null
$$;
revoke execute on function public.notify(uuid, text, text, text) from public, anon, authenticated;

create function public.lei_text(bani integer) returns text language sql immutable as $$
  select case when bani % 100 = 0 then (bani / 100)::text else replace(to_char(bani / 100.0, 'FM999999990.00'), '.', ',') end || ' lei'
$$;

create function public.notify_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cat text;
begin
  select name_ro into cat from public.categories where id = new.category_id;
  perform public.notify(p.id, 'Task nou în Sector 3', cat || ' · ' || public.lei_text(new.labor_bani), '/task/' || new.id)
  from public.profiles p
  where p.id_verified and p.payouts_enabled and p.id <> new.client_id;
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;
create trigger tasks_notify_insert after insert on public.tasks
  for each row execute function public.notify_task_insert();

create function public.notify_task_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare url text := '/task/' || new.id;
begin
  if new.receipt_released_at is not null and old.receipt_released_at is null then
    perform public.notify(new.provider_id, 'Bonul ți-a fost rambursat',
      public.lei_text(new.receipt_bani) || ' pleacă spre contul tău.', url);
  end if;
  if new.status = old.status then return null; end if;
  case new.status
    when 'needs_client_auth' then
      perform public.notify(new.client_id, 'Confirmă plata', 'Banca ta cere confirmarea. Ai 2 ore.', url);
    when 'accepted' then
      perform public.notify(new.client_id, 'Task acceptat',
        public.public_name(new.provider_id) || ' vine să te ajute.', url);
    when 'done' then
      perform public.notify(new.client_id, 'Task gata', 'Confirmă că ai primit sau spune-ne în 48h dacă ceva nu e în regulă.', url);
    when 'disputed' then
      perform public.notify(new.provider_id, 'Reclamație deschisă', 'Plata e oprită până o rezolvăm. Te contactăm.', url);
    when 'paid_out' then
      perform public.notify(new.provider_id, 'Bani primiți', public.lei_text(new.labor_bani) || ' pleacă spre contul tău.', url);
    when 'cancelled' then
      if new.provider_id is not null then
        perform public.notify(new.provider_id, 'Task anulat', 'Clientul a anulat task-ul.', url);
      end if;
    else null;
  end case;
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;
create trigger tasks_notify_update after update of status, receipt_released_at on public.tasks
  for each row execute function public.notify_task_update();

-- The text of a chat message never goes into a push (it would show on a locked screen).
create function public.notify_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  perform public.notify(case when new.sender_id = t.client_id then t.provider_id else t.client_id end,
    'Mesaj nou de la ' || public.public_name(new.sender_id), 'Deschide conversația.', '/chat/' || new.task_id);
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_message();

-- Atomic claim for send-push: two runs never get the same rows.
create function public.claim_notifications(p_limit int) returns setof public.notifications
language sql security definer set search_path = '' as $$
  update public.notifications set sent_at = now()
  where id in (select id from public.notifications where sent_at is null order by id limit p_limit for update skip locked)
  returning *
$$;
revoke execute on function public.claim_notifications(int) from public, anon, authenticated;
grant execute on function public.claim_notifications(int) to service_role;
