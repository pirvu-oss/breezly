begin;
select plan(17);

-- Users: A and B clients, P verified provider, U unverified provider.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@t.ro'),
  ('00000000-0000-0000-0000-00000000000b', 'b@t.ro'),
  ('00000000-0000-0000-0000-00000000000c', 'p@t.ro'),
  ('00000000-0000-0000-0000-00000000000d', 'u@t.ro');
select is((select count(*)::int from public.profiles), 4, 'profile created by trigger for each auth user');
update public.profiles set is_provider = true, id_verified = true, payouts_enabled = true where id = '00000000-0000-0000-0000-00000000000c';
update public.profiles set is_provider = true where id = '00000000-0000-0000-0000-00000000000d';
insert into public.provider_tax_info (user_id, legal_name, cnp, address, birth_date)
  values ('00000000-0000-0000-0000-00000000000c', 'Ion Pop', '1900101123456', 'Str. X 1, S3', '1990-01-01');

-- Act as client A
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000a', 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0') $$,
  'client inserts valid task');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000a', 'assembly', 'x', 'y', now() + interval '1 day', 3000, 1, 'B2-1.0') $$,
  'P0001', null, 'client insert with wrong fee_bani fails');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, status, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000a', 'assembly', 'x', 'y', now() + interval '1 day', 3000, 240, 'accepted', 'B2-1.0') $$,
  null, null, 'client cannot insert non-open task');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000b', 'assembly', 'x', 'y', now() + interval '1 day', 3000, 240, 'B2-1.0') $$,
  null, null, 'client cannot insert a task for someone else');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, budget_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000a', 'assembly', 'x', 'y', now() + interval '1 day', 3000, 240, 500, 'B2-1.0') $$,
  'P0001', null, 'budget on non-shopping category fails');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000000a', 'assembly', 'x', 'y', now() + interval '6 days', 3000, 240, 'B2-1.0') $$,
  'P0001', null, 'more than 5 days ahead fails');
select throws_ok($$ update public.tasks set status = 'done' $$, '42501', null, 'client cannot update status');
reset role;
select is((select status::text from public.tasks limit 1), 'open', 'status unchanged');

-- Client B
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*)::int from public.tasks), 0, 'client B cannot see client A tasks');
select is((select count(*)::int from public.provider_tax_info), 0, 'other user cannot read provider_tax_info');

-- Unverified provider
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}';
select is((select count(*)::int from public.tasks), 0, 'unverified provider sees no open tasks');
select throws_ok($$ update public.profiles set id_verified = true where id = '00000000-0000-0000-0000-00000000000d' $$,
  null, null, 'user cannot verify themselves');

-- Verified provider
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select is((select count(*)::int from public.tasks where status = 'open'), 1, 'verified provider sees open tasks');
select is((select count(*)::int from public.provider_tax_info), 1, 'owner reads own tax info');

reset role;
update public.tasks set provider_id = '00000000-0000-0000-0000-00000000000c', status = 'accepted';
select set_config('t.id', (select id::text from public.tasks limit 1), true);
set local role authenticated;
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', '%s/bon.jpg') $$, current_setting('t.id')),
  'assigned provider uploads receipt');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', '%s/fals.jpg') $$, current_setting('t.id')),
  '42501', null, 'stranger cannot upload receipt');

select * from finish();
rollback;
