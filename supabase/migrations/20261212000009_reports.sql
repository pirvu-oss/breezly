-- "Raportează" (DSA art. 16), the admin's decision on it (art. 17), DAC7 quarterly report, GDPR export.

create table public.reports (
  id bigserial primary key,
  reporter_id uuid references public.profiles on delete set null,  -- the record stays (DSA 12.1)
  target_type text not null check (target_type in ('task', 'user', 'review', 'message')),
  target_id text not null check (length(target_id) <= 100),  -- review: '<task_id>/<author_id>'
  reason text not null check (reason in ('frauda', 'abuz', 'ilegal', 'spam', 'altceva')),
  details text check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'resolved')),
  decision text,
  resolved_by uuid references public.profiles on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_open_idx on public.reports (created_at) where status = 'open';

revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, target_type, target_id, reason, details) on public.reports to authenticated;
grant usage on sequence public.reports_id_seq to authenticated, service_role;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
-- The reported person never sees who reported them.
create policy reports_select on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- Whose content it is: a task is its client's, a review its author's, a message its sender's.
create function public.report_target_owner(p_type text, p_id text) returns uuid
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'user' then (select id from public.profiles where id::text = p_id)
    when 'task' then (select client_id from public.tasks where id::text = p_id)
    when 'message' then (select sender_id from public.messages where id::text = p_id)
    when 'review' then (select author_id from public.reviews where task_id::text || '/' || author_id::text = p_id)
  end
$$;
revoke execute on function public.report_target_owner(text, text) from public, anon, authenticated;

-- dismiss | resolve (no measure) | hide_review | ban_user. The note is the statement of reasons:
-- the reporter gets it, and so does whoever a measure hits.
create function public.resolve_report(p_id bigint, p_action text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports; owner uuid; note text := btrim(coalesce(p_note, ''));
begin
  if not public.is_admin() then raise exception 'Doar adminul poate face asta' using errcode = '42501'; end if;
  if length(note) < 10 then raise exception 'Scrie motivarea (minim 10 caractere)'; end if;
  select * into r from public.reports where id = p_id for update;
  if r.id is null then raise exception 'Raportare inexistentă'; end if;
  if r.status <> 'open' then raise exception 'Raportarea a fost deja rezolvată'; end if;
  owner := public.report_target_owner(r.target_type, r.target_id);
  case p_action
    when 'dismiss', 'resolve' then null;
    when 'hide_review' then
      if r.target_type <> 'review' or owner is null then raise exception 'Doar o recenzie se poate ascunde'; end if;
      update public.reviews set hidden_at = coalesce(hidden_at, now()) where task_id::text || '/' || author_id::text = r.target_id;
      perform public.notify(owner, 'Recenzia ta a fost ascunsă', note, '/');
    when 'ban_user' then
      if owner is null then raise exception 'Nu găsesc autorul conținutului'; end if;
      update public.profiles set banned_at = coalesce(banned_at, now()), banned_reason = note where id = owner;
      update public.tasks set status = 'cancelled' where client_id = owner and status = 'open';
      perform public.notify(owner, 'Contul tău a fost suspendat', note, '/');
    else raise exception 'Acțiune necunoscută';
  end case;
  update public.reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end,
    decision = note, resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  perform public.notify(r.reporter_id, 'Am analizat raportarea ta', note, '/');
end $$;
revoke execute on function public.resolve_report(bigint, text, text) from public, anon;
grant execute on function public.resolve_report(bigint, text, text) to authenticated;

-- DAC7: per provider, what was paid out to them in the quarter (labour only, never the receipt),
-- and the commission Beezly kept on those tasks. Quarter limits in Romanian time.
create function public.dac7_report(p_year int, p_quarter int) returns table (
  provider_id uuid, legal_name text, cnp text, address text, birth_date date,
  tasks_paid int, income_bani bigint, fees_bani bigint)
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz; until timestamptz;
begin
  if not public.is_admin() then raise exception 'Doar adminul poate face asta' using errcode = '42501'; end if;
  if p_quarter not between 1 and 4 then raise exception 'Trimestrul e între 1 și 4'; end if;
  since := make_timestamptz(p_year, (p_quarter - 1) * 3 + 1, 1, 0, 0, 0, 'Europe/Bucharest');
  until := make_timestamptz(p_year + p_quarter / 4, (p_quarter % 4) * 3 + 1, 1, 0, 0, 0, 'Europe/Bucharest');
  return query
  select x.user_id, x.legal_name, x.cnp, x.address, x.birth_date,
    count(*)::int, sum(l.amount_bani)::bigint,
    sum(t.fee_bani - round(coalesce(t.dispute_refund_bani, 0) * 8 / 100.0))::bigint
  from public.ledger_entries l
  join public.tasks t on t.id = l.task_id
  join public.provider_tax_info x on x.user_id = t.provider_id
  where l.kind = 'labor_transfer' and l.created_at >= since and l.created_at < until
  group by x.user_id, x.legal_name, x.cnp, x.address, x.birth_date
  order by x.legal_name;
end $$;
revoke execute on function public.dac7_report(int, int) from public, anon;
grant execute on function public.dac7_report(int, int) to authenticated;

-- GDPR art. 15/20: everything we keep about the caller, as one JSON.
create function public.my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'consents', (select coalesce(jsonb_agg(c), '[]') from public.consents c where c.user_id = auth.uid()),
    'tax_info', (select to_jsonb(x) from public.provider_tax_info x where x.user_id = auth.uid()),
    'tasks', (select coalesce(jsonb_agg(t), '[]') from public.tasks t where auth.uid() in (t.client_id, t.provider_id)),
    'reviews_written', (select coalesce(jsonb_agg(v), '[]') from public.reviews v where v.author_id = auth.uid()),
    'reviews_received', (select coalesce(jsonb_agg(v), '[]') from public.reviews v where v.subject_id = auth.uid()),
    'messages_sent', (select coalesce(jsonb_agg(m), '[]') from public.messages m where m.sender_id = auth.uid()),
    'reports', (select coalesce(jsonb_agg(r), '[]') from public.reports r where r.reporter_id = auth.uid()))
  where auth.uid() is not null
$$;
revoke execute on function public.my_data() from public, anon;
grant execute on function public.my_data() to authenticated;
