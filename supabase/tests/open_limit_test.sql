begin;
select plan(2);
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000a1', '+40700000001');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  select '00000000-0000-0000-0000-0000000000a1', 'assembly', 'Task ' || i, 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0'
  from generate_series(1, 10) i;
select is((select count(*)::int from public.tasks), 10, 'ten open tasks are fine');
select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000a1', 'assembly', 'Al 11-lea', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0') $$,
  'P0001', null, 'the eleventh is refused');
select * from finish();
rollback;
