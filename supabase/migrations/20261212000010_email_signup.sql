-- Email + password signup (plan 6). The phone typed at signup arrives in user metadata and is
-- NOT SMS-verified, so the "telefon" badge now comes from auth.users.phone (set only by SMS sign-in).

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare typed text := new.raw_user_meta_data ->> 'phone';
begin
  insert into public.profiles (id, phone)
  values (new.id, coalesce(new.phone, case when typed ~ '^\+40\d{9}$' then typed end));
  return new;
end $$;

create or replace function public.phone_verified(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_id and nullif(phone, '') is not null)
$$;
revoke execute on function public.phone_verified(uuid) from public, anon, authenticated;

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
      case when public.phone_verified(p.id) then 'telefon' end,
      case when p.id_verified then 'identitate' end,
      case when d.n >= 10 and r.rating >= 4.5 then 'albina_harnica' end,
      case when p.record_checked_at is not null then 'cazier' end], null)),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select v.task_id, v.author_id, v.stars, v.body, v.created_at, public.public_name(v.author_id) as author_name
      from public.reviews v where v.subject_id = p_id and v.hidden_at is null order by v.created_at desc limit 20) x), '[]'::jsonb))
  from p, r, d, o
  where p.deletion_requested_at is null and p.banned_at is null
$$;
