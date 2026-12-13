-- Profile photos: one per person, in a public bucket (fast, cached). Admin checks each new photo
-- in beta; only approved photos show to other people. Pending ones show only to their owner.

alter table public.profiles
  add column avatar_path text,
  add column avatar_status text check (avatar_status in ('pending', 'approved', 'rejected'));

-- Public bucket: anyone with the link sees the file, so paths carry a timestamp and the app never lists them.
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
create policy avatars_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- The app uploads to avatars/<my id>/<file>, then calls this. A new photo always goes back to review.
create function public.set_avatar(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Neautentificat'; end if;
  if p_path is null or p_path not like auth.uid()::text || '/%' or p_path like '%..%' then
    raise exception 'Poză invalidă';
  end if;
  update public.profiles set avatar_path = p_path, avatar_status = 'pending' where id = auth.uid();
end $$;

create function public.review_avatar(p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Doar adminul poate verifica pozele'; end if;
  update public.profiles set avatar_status = case when p_ok then 'approved' else 'rejected' end
    where id = p_user and avatar_path is not null;
  perform public.notify(p_user,
    case when p_ok then 'Poza ta de profil e verificată' else 'Poza ta de profil nu a fost acceptată' end,
    case when p_ok then 'Vecinii te recunosc acum mai ușor.' else 'Pune o poză clară cu fața ta, fără ochelari de soare.' end,
    '/profile');
end $$;

-- Approved photo of anyone (for chat, task and review headers); null otherwise.
create function public.public_avatar(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select avatar_path from public.profiles
  where id = p_id and avatar_status = 'approved' and deletion_requested_at is null and banned_at is null
$$;

revoke execute on function public.set_avatar(text), public.review_avatar(uuid, boolean), public.public_avatar(uuid) from public, anon;
grant execute on function public.set_avatar(text), public.review_avatar(uuid, boolean), public.public_avatar(uuid) to authenticated;

-- Public profile: adds the approved photo, the "Poză verificată" badge and each reviewer's photo.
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
    'avatar_path', public.public_avatar(p.id),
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
      case when p.avatar_status = 'approved' then 'poza' end,
      case when d.n >= 10 and r.rating >= 4.5 then 'albina_harnica' end,
      case when p.record_checked_at is not null then 'cazier' end], null)),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select v.task_id, v.author_id, v.stars, v.body, v.created_at, public.public_name(v.author_id) as author_name,
             public.public_avatar(v.author_id) as author_avatar
      from public.reviews v where v.subject_id = p_id and v.hidden_at is null order by v.created_at desc limit 20) x), '[]'::jsonb))
  from p, r, d, o
  where p.deletion_requested_at is null and p.banned_at is null
$$;
