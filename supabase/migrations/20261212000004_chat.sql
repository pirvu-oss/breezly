-- Chat per task: only the client and the provider, text or one photo per message.
-- Visible once someone accepted; writable only while the task is still moving.

create table public.messages (
  id bigserial primary key,
  task_id uuid not null references public.tasks,
  sender_id uuid not null references public.profiles on delete cascade,
  body text check (length(btrim(body)) between 1 and 2000),
  image_path text,
  created_at timestamptz not null default now(),
  check ((body is null) <> (image_path is null))
);
create index messages_task_idx on public.messages (task_id, id);

create function public.chat_party(p_task text, p_writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.id::text = p_task and t.provider_id is not null
    and auth.uid() in (t.client_id, t.provider_id)
    and t.status = any (case when p_writing then array['needs_client_auth', 'accepted', 'done', 'disputed']::public.task_status[]
                             else array['needs_client_auth', 'accepted', 'done', 'disputed', 'paid_out']::public.task_status[] end))
    and (not p_writing or exists (select 1 from public.profiles where id = auth.uid() and deletion_requested_at is null))
$$;

revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (task_id, sender_id, body, image_path) on public.messages to authenticated;
grant all on public.messages to service_role;
grant usage on sequence public.messages_id_seq to authenticated, service_role;
alter table public.messages enable row level security;
create policy messages_select on public.messages for select to authenticated
  using (public.chat_party(task_id::text, false) or public.is_admin());
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.chat_party(task_id::text, true)
    and (image_path is null or image_path like task_id::text || '/%'));

-- Photos: private bucket, path <task_id>/<file>.
insert into storage.buckets (id, name, public) values ('chat', 'chat', false) on conflict (id) do nothing;
create policy chat_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'chat' and public.chat_party((storage.foldername(name))[1], true));
create policy chat_select on storage.objects for select to authenticated using (
  bucket_id = 'chat' and (public.is_admin() or public.chat_party((storage.foldername(name))[1], false)));

-- Live updates in the app (the publication only exists on Supabase).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
revoke execute on function public.chat_party(text, boolean) from public, anon;
grant execute on function public.chat_party(text, boolean) to authenticated, service_role;
