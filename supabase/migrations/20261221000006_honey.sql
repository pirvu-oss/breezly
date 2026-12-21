-- "Miere" (design §5): virtual points, no cash value. v1 is earn-and-show only, computed from paid-out tasks
-- and reviews, so there is no balance to get out of sync. Spending it on the 8% fee comes with real money.
-- shortcut: rates are constants here, move them to a table when they start changing often.
create function public.my_honey() returns jsonb
language sql stable security definer set search_path = '' as $$
  with c as (select count(*)::int as n from public.tasks where client_id = auth.uid() and status = 'paid_out'),
  p as (select count(*)::int as n from public.tasks where provider_id = auth.uid() and status = 'paid_out'),
  r as (select count(*) filter (where stars = 5)::int as five, round(avg(stars)::numeric, 1) as rating
        from public.reviews where subject_id = auth.uid() and hidden_at is null)
  select jsonb_build_object(
    'honey', c.n * 10 + p.n * 10 + r.five * 5,
    'level', case when p.n >= 50 and r.rating >= 4.8 then 'Regina roiului'
                  when p.n >= 10 and r.rating >= 4.5 then 'Albină harnică'
                  when p.n > 0 then 'Albină' end,
    'next', case when p.n < 10 then 10 - p.n when p.n < 50 then 50 - p.n end)
  from c, p, r
$$;
revoke execute on function public.my_honey() from public, anon;
grant execute on function public.my_honey() to authenticated;
