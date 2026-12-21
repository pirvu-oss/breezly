-- Admin: switch a category on/off without SQL (e.g. pause Farmacie until the lawyer answers).
create function public.admin_categories() returns setof public.categories
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Doar adminul poate face asta' using errcode = '42501'; end if;
  return query select * from public.categories order by id;
end $$;
create function public.admin_set_category(p_id text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Doar adminul poate face asta' using errcode = '42501'; end if;
  update public.categories set active = p_active where id = p_id;
end $$;
revoke execute on function public.admin_categories(), public.admin_set_category(text, boolean) from public, anon;
grant execute on function public.admin_categories(), public.admin_set_category(text, boolean) to authenticated;
