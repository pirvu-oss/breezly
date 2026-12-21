begin;
select plan(3);
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+40700000002'),
  ('00000000-0000-0000-0000-0000000000c1', '+40700000003');
update public.profiles set id_verified = true, payouts_enabled = true where id <> '00000000-0000-0000-0000-0000000000a1';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$ update public.profiles set notify_categories = '{pets}' where id = '00000000-0000-0000-0000-0000000000b1' $$,
  'a provider saves their categories');
reset role;

insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000a1', 'assembly', 'Dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000b1'), 0,
  'no ping outside the chosen categories');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000c1'), 1,
  'providers with no choice get everything');
select * from finish();
rollback;
