-- Termeni 11.5: a provider giving back an accepted task is noted on their profile. Written by cancel-accepted
-- (service role). The public profile shows the count of the last 90 days.
create table public.provider_backouts (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks on delete cascade,
  provider_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.provider_backouts enable row level security;  -- no policies: only the service role and SQL see rows
revoke all on public.provider_backouts from anon, authenticated;

create or replace function public.public_profile(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (select * from public.profiles where id = p_id),
  r as (select round(avg(stars)::numeric, 1) as rating, count(*)::int as n
        from public.reviews where subject_id = p_id and hidden_at is null),
  d as (select count(*)::int as n from public.tasks where provider_id = p_id and status = 'paid_out'),
  o as (select round(100.0 * count(*) filter (where checked_in_at <= scheduled_at + interval '15 minutes')
                     / nullif(count(*), 0))::int as pct
        from public.tasks where provider_id = p_id and checked_in_at is not null),
  b as (select count(*)::int as n from public.provider_backouts where provider_id = p_id and created_at > now() - interval '90 days')
  select jsonb_build_object(
    'id', p.id,
    'name', public.public_name(p.id),
    'avatar_path', public.public_avatar(p.id),
    'member_since', p.created_at,
    'is_provider', p.is_provider,
    'can_request', p.id_verified and p.payouts_enabled,
    'rating', r.rating,
    'reviews_count', r.n,
    'tasks_done', d.n,
    'on_time_pct', o.pct,
    'backouts_90d', b.n,
    'badges', to_jsonb(array_remove(array[
      case when public.phone_verified(p.id) then 'telefon' end,
      case when p.id_verified then 'identitate' end,
      case when p.avatar_status = 'approved' then 'poza' end,
      case when d.n >= 10 and r.rating >= 4.5 then 'albina_harnica' end,
      case when p.record_checked_at is not null then 'cazier' end], null)),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select v.task_id, v.author_id, v.stars, v.body, v.created_at, public.public_name(v.author_id) as author_name,
             public.public_avatar(v.author_id) as author_avatar
      from public.reviews v where v.subject_id = p_id and v.hidden_at is null order by v.created_at desc limit 20) x), '[]'::jsonb))
  from p, r, d, o, b
  where p.deletion_requested_at is null and p.banned_at is null
$$;
