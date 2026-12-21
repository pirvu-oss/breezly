begin;
select plan(3);
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'), ('00000000-0000-0000-0000-0000000000b1', '+40700000002');
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000a1', 'assembly', 'Dulap', 'Str. Y 2',
          now() + interval '1 day', 3000, 240, 'B2-1.0');
insert into public.provider_backouts (task_id, provider_id) values
  ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000b1');
insert into public.provider_backouts (task_id, provider_id, created_at) values
  ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000b1', now() - interval '100 days');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((public.public_profile('00000000-0000-0000-0000-0000000000b1') ->> 'backouts_90d')::int, 1, 'only the last 90 days count');
select throws_ok($$ select * from public.provider_backouts $$, '42501', null, 'users cannot read the table');
select throws_ok($$ insert into public.provider_backouts (task_id, provider_id) values
  ('00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'nor write it');
select * from finish();
rollback;
