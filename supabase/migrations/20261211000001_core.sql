-- Beezly core schema: profiles, provider tax data (DAC7), categories, tasks, money ledger.
-- Money columns are integer bani. Status and money columns are written only by
-- Edge Functions (service role); clients get column-level grants for the rest.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  phone text,
  is_provider boolean not null default false,
  is_admin boolean not null default false,
  id_verified boolean not null default false,
  stripe_account_id text unique,
  payouts_enabled boolean not null default false,
  stripe_customer_id text unique,
  default_payment_method text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, phone) values (new.id, new.phone);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;
create function public.is_verified_provider() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select id_verified and payouts_enabled from public.profiles where id = auth.uid()), false)
$$;

create table public.provider_tax_info (
  user_id uuid primary key references public.profiles on delete restrict, -- DAC7: kept as long as the law requires
  legal_name text not null,
  cnp text not null check (cnp ~ '^[1-9][0-9]{12}$'),
  address text not null,
  birth_date date not null,
  updated_at timestamptz not null default now()
);

create table public.categories (
  id text primary key,
  name_ro text not null,
  requires_receipt boolean not null default false,
  active boolean not null default true
);

create type public.task_status as enum
  ('open', 'needs_client_auth', 'accepted', 'done', 'paid_out', 'disputed', 'cancelled', 'expired');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles,
  provider_id uuid references public.profiles,
  category_id text not null references public.categories,
  description text not null check (length(description) between 3 and 2000),
  address text not null,
  sector text not null default 'S3' check (sector = 'S3'),
  scheduled_at timestamptz not null,
  labor_bani integer not null check (labor_bani >= 2000),
  budget_bani integer not null default 0 check (budget_bani between 0 and 30000),
  fee_bani integer not null,
  receipt_bani integer check (receipt_bani >= 0),
  receipt_path text,
  status public.task_status not null default 'open',
  payment_intent_id text,
  charge_id text,
  dispute_text text,
  accepted_at timestamptz,
  done_at timestamptz,
  receipt_released_at timestamptz,
  labor_released_at timestamptz,
  created_at timestamptz not null default now(),
  check (receipt_bani is null or receipt_bani <= budget_bani)
);
create index tasks_status_idx on public.tasks (status);
create index tasks_client_idx on public.tasks (client_id);
create index tasks_provider_idx on public.tasks (provider_id);

-- Guard for client inserts (the app validates too; this is the real check).
create function public.check_new_task() returns trigger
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
  return new;
end $$;
create trigger tasks_check_new before insert on public.tasks
  for each row execute function public.check_new_task();

create table public.ledger_entries (
  id bigserial primary key,
  task_id uuid not null references public.tasks,
  kind text not null check (kind in ('hold', 'capture', 'fee', 'receipt_transfer', 'labor_transfer', 'refund')),
  amount_bani integer not null,
  stripe_object_id text not null,
  created_at timestamptz not null default now(),
  unique (kind, stripe_object_id)
);
create index ledger_task_idx on public.ledger_entries (task_id);

-- Privileges: start from nothing, grant only what clients may touch.
revoke all on public.profiles, public.provider_tax_info, public.categories, public.tasks, public.ledger_entries
  from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update on public.provider_tax_info to authenticated;
grant select on public.categories to anon, authenticated;
grant select on public.tasks to authenticated;
grant insert (client_id, category_id, description, address, scheduled_at, labor_bani, budget_bani, fee_bani)
  on public.tasks to authenticated;
grant select on public.ledger_entries to authenticated;
grant all on public.profiles, public.provider_tax_info, public.categories, public.tasks, public.ledger_entries
  to service_role;
grant usage on sequence public.ledger_entries_id_seq to service_role;

alter table public.profiles enable row level security;
alter table public.provider_tax_info enable row level security;
alter table public.categories enable row level security;
alter table public.tasks enable row level security;
alter table public.ledger_entries enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy tax_select on public.provider_tax_info for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy tax_insert on public.provider_tax_info for insert to authenticated
  with check (user_id = auth.uid());
create policy tax_update on public.provider_tax_info for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy categories_select on public.categories for select to anon, authenticated using (active);

create policy tasks_select on public.tasks for select to authenticated using (
  client_id = auth.uid() or provider_id = auth.uid()
  or (status = 'open' and public.is_verified_provider())
  or public.is_admin());
create policy tasks_insert on public.tasks for insert to authenticated
  with check (client_id = auth.uid());

create policy ledger_select on public.ledger_entries for select to authenticated using (
  public.is_admin() or exists (select 1 from public.tasks t where t.id = task_id
    and (t.client_id = auth.uid() or t.provider_id = auth.uid())));

-- Receipts bucket: private; path <task_id>/<file>. Upload only by the task's provider.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false)
  on conflict (id) do nothing;
create policy receipts_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'receipts' and exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and t.provider_id = auth.uid() and t.status = 'accepted'));
create policy receipts_select on storage.objects for select to authenticated using (
  bucket_id = 'receipts' and (public.is_admin() or exists (select 1 from public.tasks t
    where t.id::text = (storage.foldername(name))[1] and (t.client_id = auth.uid() or t.provider_id = auth.uid()))));
