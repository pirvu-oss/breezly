-- Live walk ("ca la Glovo"): while a task is accepted the provider starts a walk; the phone sends a GPS point
-- at most every 10 s / 15 m; the client follows the bee on a map (Realtime on task_track) and gets a report
-- (duration, distance, route) at the end. Points stay for disputes, like chat photos.
-- Also: chat message kinds for the quick actions ("Cere o poză", "Totul ok?", "Problemă").

alter table public.tasks
  add column walk_started_at timestamptz,
  add column walk_ended_at timestamptz,
  add column walk_distance_m integer check (walk_distance_m >= 0);

create table public.task_track (
  id bigserial primary key,
  task_id uuid not null references public.tasks on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  at timestamptz not null default now()
);
create index task_track_task_idx on public.task_track (task_id, id);

-- Points only from the task's provider, only between start and end of the walk, max 2000 per task.
create function public.check_track_point() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  if t.id is null or t.provider_id is distinct from auth.uid() or t.status <> 'accepted'
     or t.walk_started_at is null or t.walk_ended_at is not null then
    raise exception 'Locația se trimite doar în timpul plimbării';
  end if;
  if (select count(*) from public.task_track where task_id = new.task_id) >= 2000 then
    raise exception 'Prea multe puncte pentru o plimbare';
  end if;
  new.at := now();
  return new;
end $$;
create trigger task_track_check before insert on public.task_track
  for each row execute function public.check_track_point();

revoke all on public.task_track from anon, authenticated;
grant select on public.task_track to authenticated;
grant insert (task_id, lat, lng) on public.task_track to authenticated;
grant all on public.task_track to service_role;
grant usage on sequence public.task_track_id_seq to authenticated, service_role;
alter table public.task_track enable row level security;
create policy task_track_select on public.task_track for select to authenticated
  using (public.chat_party(task_id::text, false) or public.is_admin());
create policy task_track_insert on public.task_track for insert to authenticated
  with check (exists (select 1 from public.tasks t where t.id = task_id and t.provider_id = auth.uid()));

create function public.start_walk(p_task uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null or t.provider_id is distinct from auth.uid() then
    raise exception 'Doar prestatorul task-ului poate porni plimbarea';
  end if;
  if t.status <> 'accepted' then raise exception 'Plimbarea pornește cât task-ul e acceptat'; end if;
  if t.walk_ended_at is not null then raise exception 'Plimbarea s-a încheiat deja'; end if;
  if t.walk_started_at is null then
    update public.tasks set walk_started_at = now() where id = p_task;
    perform public.notify(t.client_id, '🐾 A început plimbarea',
      'Vezi live pe hartă unde e ' || public.public_name(t.provider_id) || '.', '/task/' || t.id);
  end if;
  return coalesce(t.walk_started_at, now());
end $$;

-- Great-circle metres between two points.
create function public.geo_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- Ends the walk and stores its distance, summed over the recorded points. Returns metres.
create function public.end_walk(p_task uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare t public.tasks; d integer;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null or t.provider_id is distinct from auth.uid() then
    raise exception 'Doar prestatorul task-ului poate opri plimbarea';
  end if;
  if t.walk_started_at is null then raise exception 'Plimbarea nu a pornit'; end if;
  if t.walk_ended_at is not null then return t.walk_distance_m; end if;
  select coalesce(round(sum(public.geo_m(lat, lng, plat, plng))), 0)::int into d from (
    select lat, lng, lag(lat) over w as plat, lag(lng) over w as plng
    from public.task_track where task_id = p_task window w as (order by id)) x
  where plat is not null;
  update public.tasks set walk_ended_at = now(), walk_distance_m = d where id = p_task;
  perform public.notify(t.client_id, 'Plimbarea s-a încheiat',
    to_char(d / 1000.0, 'FM990.0') || ' km în ' || greatest(1, round(extract(epoch from now() - t.walk_started_at) / 60))::int
    || ' min. Vezi traseul.', '/task/' || t.id);
  return d;
end $$;

revoke execute on function public.start_walk(uuid), public.end_walk(uuid) from public, anon;
grant execute on function public.start_walk(uuid), public.end_walk(uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.task_track;
  end if;
end $$;

-- Chat quick actions. Text kinds still carry a short body (shown as-is; old app versions see plain text).
alter table public.messages add column kind text not null default 'text'
  check (kind in ('text', 'photo_request', 'ok_check', 'ok', 'issue'));
grant insert (kind) on public.messages to authenticated;

-- Push titles for the quick actions; the body stays generic (it would show on a locked screen).
create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  perform public.notify(case when new.sender_id = t.client_id then t.provider_id else t.client_id end,
    case new.kind
      when 'photo_request' then '📸 ' || public.public_name(new.sender_id) || ' îți cere o poză'
      when 'ok_check' then public.public_name(new.sender_id) || ' întreabă dacă e totul ok'
      when 'issue' then '⚠️ ' || public.public_name(new.sender_id) || ' semnalează o problemă'
      else 'Mesaj nou de la ' || public.public_name(new.sender_id) end,
    'Deschide conversația.', '/chat/' || new.task_id);
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;
