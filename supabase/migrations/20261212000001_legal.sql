-- Legal: proof of consent (Terms + art. 1203 clauses at sign-up, OUG 34/2014 withdrawal box per task)
-- and account deletion (App Store 5.1.1(v)). Texts and versions live in app/lib/legal.

create table public.consents (
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('terms', 'unusual_clauses')),
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, kind, version)
);
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;
grant insert (user_id, kind, version) on public.consents to authenticated;
grant all on public.consents to service_role;
alter table public.consents enable row level security;
create policy consents_select on public.consents for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy consents_insert on public.consents for insert to authenticated
  with check (user_id = auth.uid());

alter table public.tasks add column withdrawal_consent_version text, add column withdrawal_consent_at timestamptz;
grant insert (withdrawal_consent_version) on public.tasks to authenticated;

create or replace function public.check_new_task() returns trigger
language plpgsql set search_path = '' as $$
declare needs_receipt boolean;
begin
  if new.status <> 'open' or new.provider_id is not null then
    raise exception 'Un task nou trebuie să fie deschis și fără prestator';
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
  new.withdrawal_consent_at := now();
  return new;
end $$;

alter table public.profiles add column deletion_requested_at timestamptz;

-- A deleting provider stops seeing open tasks right away.
create or replace function public.is_verified_provider() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select id_verified and payouts_enabled and deletion_requested_at is null
    from public.profiles where id = auth.uid()), false)
$$;

-- Deactivates now; purge_deleted_accounts() finishes the job after 14 days.
create function public.request_account_deletion() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Neautentificat'; end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = auth.uid();
  update public.tasks set status = 'cancelled' where client_id = auth.uid() and status = 'open';
end $$;
revoke execute on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

-- Waits while any task is still moving money. Accounts with history are anonymised
-- (tasks, ledger and DAC7 data must be kept by law); accounts without history are deleted.
create function public.purge_deleted_accounts() returns int
language plpgsql security definer set search_path = '' as $$
declare u record; n int := 0;
begin
  for u in
    select p.id from public.profiles p
    where p.deletion_requested_at < now() - interval '14 days'
      and (p.phone is not null or p.full_name is not null)  -- not yet anonymised
  loop
    continue when exists (select 1 from public.tasks t where (t.client_id = u.id or t.provider_id = u.id)
      and t.status not in ('paid_out', 'cancelled', 'expired'));
    if exists (select 1 from public.tasks t where t.client_id = u.id or t.provider_id = u.id)
       or exists (select 1 from public.provider_tax_info x where x.user_id = u.id) then
      update public.profiles set full_name = null, phone = null, default_payment_method = null where id = u.id;
      update auth.users set phone = null, email = null where id = u.id;
    else
      delete from auth.users where id = u.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.purge_deleted_accounts() from public, anon, authenticated;
grant execute on function public.purge_deleted_accounts() to service_role;
