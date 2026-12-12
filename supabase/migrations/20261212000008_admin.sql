-- Plan 3: dispute decisions, account suspension, check-in on arrival, direct requests ("Cere ajutor"),
-- admin flags for providers. Money moves only in the resolve-dispute Edge Function.

alter table public.tasks
  add column dispute_photos text[] not null default '{}',
  add column dispute_resolution text check (dispute_resolution in ('pay', 'partial', 'refund')),
  add column dispute_refund_bani integer check (dispute_refund_bani >= 0),
  add column dispute_note text,
  add column dispute_resolved_at timestamptz,
  add column checked_in_at timestamptz,
  add column checkin_path text,
  add column requested_provider_id uuid references public.profiles;
grant insert (requested_provider_id) on public.tasks to authenticated;

alter table public.profiles add column banned_at timestamptz, add column banned_reason text;
alter table public.reviews add column hidden_at timestamptz;

-- A suspended provider stops seeing and accepting open tasks right away.
create or replace function public.is_verified_provider() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select id_verified and payouts_enabled and deletion_requested_at is null and banned_at is null
    from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.check_new_task() returns trigger
language plpgsql set search_path = '' as $$
declare needs_receipt boolean;
begin
  if new.status <> 'open' or new.provider_id is not null then
    raise exception 'Un task nou trebuie să fie deschis și fără prestator';
  end if;
  if exists (select 1 from public.profiles where id = new.client_id and banned_at is not null) then
    raise exception 'Contul tău e suspendat';
  end if;
  if new.fee_bani <> round(new.labor_bani * 8 / 100.0) then
    raise exception 'Comisionul trebuie să fie 8%% din manoperă';
  end if;
  select requires_receipt into needs_receipt from public.categories where id = new.category_id and active;
  if needs_receipt is null then raise exception 'Categorie invalidă'; end if;
  if not needs_receipt and new.budget_bani > 0 then
    raise exception 'Bugetul de cumpărături e doar pentru Cumpărături & Comisioane';
  end if;
  if new.scheduled_at < now() - interval '5 minutes' or new.scheduled_at > now() + interval '5 days' then
    raise exception 'Poți programa între acum și 5 zile înainte';
  end if;
  if new.withdrawal_consent_version is null then
    raise exception 'Bifează acordul privind dreptul de retragere';
  end if;
  if new.requested_provider_id is not null then
    if new.requested_provider_id = new.client_id then raise exception 'Nu-ți poți cere ajutor ție'; end if;
    if not public.can_be_requested(new.requested_provider_id) then
      raise exception 'Prestatorul nu poate primi cereri acum';
    end if;
  end if;
  new.withdrawal_consent_at := now();
  return new;
end $$;

-- The client can't read other profiles (RLS), so this check runs as the owner.
create function public.can_be_requested(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_id and id_verified and payouts_enabled
    and banned_at is null and deletion_requested_at is null)
$$;
revoke execute on function public.can_be_requested(uuid) from public, anon;
grant execute on function public.can_be_requested(uuid) to authenticated, service_role;

-- A task asked of one provider is theirs alone for 2 hours, then goes to the public feed.
drop policy tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated using (
  client_id = auth.uid() or provider_id = auth.uid()
  or (status = 'open' and public.is_verified_provider()
      and (requested_provider_id is null or requested_provider_id = auth.uid() or created_at < now() - interval '2 hours'))
  or public.is_admin());

create or replace function public.chat_party(p_task text, p_writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.id::text = p_task and t.provider_id is not null
    and auth.uid() in (t.client_id, t.provider_id)
    and t.status = any (case when p_writing then array['needs_client_auth', 'accepted', 'done', 'disputed']::public.task_status[]
                             else array['needs_client_auth', 'accepted', 'done', 'disputed', 'paid_out', 'refunded']::public.task_status[] end))
    and (not p_writing or exists (select 1 from public.profiles where id = auth.uid()
      and deletion_requested_at is null and banned_at is null))
$$;

create or replace function public.check_new_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  if t.id is null or new.author_id not in (t.client_id, t.provider_id) then
    raise exception 'Poți nota doar task-urile tale';
  end if;
  if t.status not in ('done', 'paid_out', 'refunded') or t.done_at is null then
    raise exception 'Poți nota după ce task-ul e gata';
  end if;
  if t.done_at < now() - interval '14 days' then
    raise exception 'Au trecut cele 14 zile în care puteai nota';
  end if;
  if exists (select 1 from public.profiles where id = new.author_id and (deletion_requested_at is not null or banned_at is not null)) then
    raise exception 'Contul nu mai poate nota';
  end if;
  new.subject_id := case when new.author_id = t.client_id then t.provider_id else t.client_id end;
  new.created_at := now();
  new.body := nullif(btrim(new.body), '');
  return new;
end $$;

-- Check-in on arrival: a photo in checkins/<task>/, from 2h before the task. On time = by start + 15 min.
insert into storage.buckets (id, name, public) values ('checkins', 'checkins', false), ('disputes', 'disputes', false)
  on conflict (id) do nothing;
create policy checkins_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'checkins' and exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and t.provider_id = auth.uid() and t.status = 'accepted'));
create policy checkins_select on storage.objects for select to authenticated using (
  bucket_id = 'checkins' and (public.is_admin() or exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and auth.uid() in (t.client_id, t.provider_id))));
-- Dispute photos: only the client, only while the 48h window is open (status done).
create policy disputes_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'disputes' and exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and t.client_id = auth.uid() and t.status = 'done'));
create policy disputes_select on storage.objects for select to authenticated using (
  bucket_id = 'disputes' and (public.is_admin() or exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and auth.uid() in (t.client_id, t.provider_id))));

create function public.check_in(p_task uuid, p_path text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null or t.provider_id is distinct from auth.uid() then
    raise exception 'Doar prestatorul task-ului poate face check-in';
  end if;
  if t.status <> 'accepted' then raise exception 'Check-in-ul se face cât task-ul e acceptat'; end if;
  if t.checked_in_at is not null then raise exception 'Ai făcut deja check-in'; end if;
  if now() < t.scheduled_at - interval '2 hours' then
    raise exception 'Check-in-ul se face cel mai devreme cu 2 ore înainte de task';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'checkins' and name = p_path
                 and (storage.foldername(name))[1] = p_task::text) then
    raise exception 'Fă o poză la sosire';
  end if;
  update public.tasks set checked_in_at = now(), checkin_path = p_path where id = p_task;
  perform public.notify(t.client_id, 'Prestatorul a ajuns',
    public.public_name(t.provider_id) || ' a făcut check-in la adresa ta.', '/task/' || t.id);
  return now();
end $$;
revoke execute on function public.check_in(uuid, text) from public, anon;
grant execute on function public.check_in(uuid, text) to authenticated;

-- Admin: identity check after the video call (beta) and the optional criminal-record badge.
create function public.admin_set_provider(p_user uuid, p_id_verified boolean, p_record_checked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare was boolean;
begin
  if not public.is_admin() then raise exception 'Doar adminul poate face asta' using errcode = '42501'; end if;
  select id_verified into was from public.profiles where id = p_user for update;
  update public.profiles set id_verified = p_id_verified,
    record_checked_at = case when p_record_checked then coalesce(record_checked_at, now()) end
  where id = p_user;
  if p_id_verified and not coalesce(was, false) then
    perform public.notify(p_user, 'Ești verificat 🐝', 'Poți accepta task-uri din Sector 3.', '/');
  end if;
end $$;
revoke execute on function public.admin_set_provider(uuid, boolean, boolean) from public, anon;
grant execute on function public.admin_set_provider(uuid, boolean, boolean) to authenticated;

-- Public profile: hidden reviews never count; review ids let people report one; "% la timp" from check-ins.
create or replace function public.public_profile(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (select * from public.profiles where id = p_id),
  r as (select round(avg(stars)::numeric, 1) as rating, count(*)::int as n
        from public.reviews where subject_id = p_id and hidden_at is null),
  d as (select count(*)::int as n from public.tasks where provider_id = p_id and status = 'paid_out'),
  o as (select round(100.0 * count(*) filter (where checked_in_at <= scheduled_at + interval '15 minutes')
                     / nullif(count(*), 0))::int as pct
        from public.tasks where provider_id = p_id and checked_in_at is not null)
  select jsonb_build_object(
    'id', p.id,
    'name', public.public_name(p.id),
    'member_since', p.created_at,
    'is_provider', p.is_provider,
    'can_request', p.id_verified and p.payouts_enabled,
    'rating', r.rating,
    'reviews_count', r.n,
    'tasks_done', d.n,
    'on_time_pct', o.pct,
    'badges', to_jsonb(array_remove(array[
      case when p.phone is not null then 'telefon' end,
      case when p.id_verified then 'identitate' end,
      case when d.n >= 10 and r.rating >= 4.5 then 'albina_harnica' end,
      case when p.record_checked_at is not null then 'cazier' end], null)),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select v.task_id, v.author_id, v.stars, v.body, v.created_at, public.public_name(v.author_id) as author_name
      from public.reviews v where v.subject_id = p_id and v.hidden_at is null order by v.created_at desc limit 20) x), '[]'::jsonb))
  from p, r, d, o
  where p.deletion_requested_at is null and p.banned_at is null
$$;

-- Notifications: direct requests go to the asked provider only; suspended providers get nothing.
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
  where p.id_verified and p.payouts_enabled and p.banned_at is null and p.id <> new.client_id;
  return null;
exception when others then
  raise warning 'notification skipped: %', sqlerrm;  -- a push must never block a money update
  return null;
end $$;

create or replace function public.notify_task_update() returns trigger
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
      if new.dispute_resolved_at is not null then
        perform public.notify(new.client_id, 'Reclamația a fost rezolvată', new.dispute_note, url);
        perform public.notify(new.provider_id, 'Reclamația a fost rezolvată', new.dispute_note, url);
      else
        perform public.notify(new.provider_id, 'Bani primiți', public.lei_text(new.labor_bani) || ' pleacă spre contul tău.', url);
      end if;
    when 'refunded' then
      perform public.notify(new.client_id, 'Ți-am returnat banii', new.dispute_note, url);
      perform public.notify(new.provider_id, 'Reclamația a fost rezolvată', new.dispute_note, url);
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
