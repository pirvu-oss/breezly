-- "De obicei 40–60 lei" at posting: middle half of the labour paid in this category. Only with 5+ paid tasks,
-- so no single neighbour's price can be read off it.
create function public.price_hint(p_category text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 5 then jsonb_build_object(
    'low', (percentile_disc(0.25) within group (order by labor_bani)),
    'high', (percentile_disc(0.75) within group (order by labor_bani))) end
  from public.tasks where category_id = p_category and status = 'paid_out'
$$;
revoke execute on function public.price_hint(text) from public, anon;
grant execute on function public.price_hint(text) to authenticated;
