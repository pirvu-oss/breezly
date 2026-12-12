-- Trust: mutual reviews after a task, public profile with badges.

-- Optional criminal-record badge, ticked by an admin (never required).
alter table public.profiles add column record_checked_at timestamptz;

create table public.reviews (
  task_id uuid not null references public.tasks,
  author_id uuid not null references public.profiles on delete cascade,
  subject_id uuid not null references public.profiles on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text check (length(body) <= 500),
  created_at timestamptz not null default now(),
  primary key (task_id, author_id)
);
create index reviews_subject_idx on public.reviews (subject_id, created_at desc);

-- Only the task's two parties, only after "gata", within 14 days. The subject is always the other party.
create function public.check_new_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  if t.id is null or new.author_id not in (t.client_id, t.provider_id) then
    raise exception 'Poți nota doar task-urile tale';
  end if;
  if t.status not in ('done', 'paid_out') or t.done_at is null then
    raise exception 'Poți nota după ce task-ul e gata';
  end if;
  if t.done_at < now() - interval '14 days' then
    raise exception 'Au trecut cele 14 zile în care puteai nota';
  end if;
  if exists (select 1 from public.profiles where id = new.author_id and deletion_requested_at is not null) then
    raise exception 'Contul e în curs de ștergere';
  end if;
  new.subject_id := case when new.author_id = t.client_id then t.provider_id else t.client_id end;
  new.created_at := now();
  new.body := nullif(btrim(new.body), '');
  return new;
end $$;
create trigger reviews_check_new before insert on public.reviews
  for each row execute function public.check_new_review();

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;
grant insert (task_id, author_id, stars, body) on public.reviews to authenticated;
grant all on public.reviews to service_role;
alter table public.reviews enable row level security;
create policy reviews_select on public.reviews for select to authenticated using (true);
create policy reviews_insert on public.reviews for insert to authenticated with check (author_id = auth.uid());

-- "Ion I." from the profile name, or the legal name a provider gave at onboarding.
create function public.public_name(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(btrim(split_part(n, ' ', 1) || ' ' || coalesce(left(nullif(split_part(n, ' ', 2), ''), 1) || '.', '')), '')
  from (select btrim(coalesce(p.full_name, x.legal_name, '')) as n
        from public.profiles p left join public.provider_tax_info x on x.user_id = p.id where p.id = p_id) s), 'Vecin')
$$;

-- Only public fields: never phone, full name, address or tax data.
create function public.public_profile(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (select * from public.profiles where id = p_id),
  r as (select round(avg(stars)::numeric, 1) as rating, count(*)::int as n from public.reviews where subject_id = p_id),
  d as (select count(*)::int as n from public.tasks where provider_id = p_id and status = 'paid_out')
  select jsonb_build_object(
    'id', p.id,
    'name', public.public_name(p.id),
    'member_since', p.created_at,
    'is_provider', p.is_provider,
    'rating', r.rating,
    'reviews_count', r.n,
    'tasks_done', d.n,
    'badges', to_jsonb(array_remove(array[
      case when p.phone is not null then 'telefon' end,
      case when p.id_verified then 'identitate' end,
      case when d.n >= 10 and r.rating >= 4.5 then 'albina_harnica' end,
      case when p.record_checked_at is not null then 'cazier' end], null)),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select v.stars, v.body, v.created_at, public.public_name(v.author_id) as author_name
      from public.reviews v where v.subject_id = p_id order by v.created_at desc limit 20) x), '[]'::jsonb))
  from p, r, d
  where p.deletion_requested_at is null
$$;
revoke execute on function public.public_profile(uuid), public.public_name(uuid) from public, anon;
grant execute on function public.public_profile(uuid), public.public_name(uuid) to authenticated, service_role;
