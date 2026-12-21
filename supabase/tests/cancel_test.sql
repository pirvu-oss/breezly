begin;
select plan(5);

insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+40700000002');
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1', 'pharmacy', 'Un sirop de tuse',
          'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$ select public.cancel_task('00000000-0000-0000-0000-00000000aa01') $$, 'P0001', null, 'a stranger cannot cancel');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$ select public.cancel_task('00000000-0000-0000-0000-00000000aa01') $$, 'the client cancels an open task');
select is((select status::text from public.tasks where id = '00000000-0000-0000-0000-00000000aa01'), 'cancelled', 'status is cancelled');
select throws_ok($$ select public.cancel_task('00000000-0000-0000-0000-00000000aa01') $$, 'P0001', null, 'a closed task cannot be cancelled again');

set local role anon;
select throws_ok($$ select public.cancel_task('00000000-0000-0000-0000-00000000aa01') $$, '42501', null, 'anon cannot call it');

select * from finish();
rollback;
