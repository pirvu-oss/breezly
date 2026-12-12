begin;
select plan(22);

-- A: client, P and Q: verified providers, B: client who gets suspended, M: admin.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a4', '+40700000031'),
  ('00000000-0000-0000-0000-0000000000c4', '+40700000032'),
  ('00000000-0000-0000-0000-0000000000d4', '+40700000033'),
  ('00000000-0000-0000-0000-0000000000b4', '+40700000034'),
  ('00000000-0000-0000-0000-0000000000f4', '+40700000035');
update public.profiles set full_name = 'Ion Ionescu', is_provider = true, id_verified = true, payouts_enabled = true
  where id in ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000d4');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-0000000000f4';

create function pg_temp.new_task(p_client text, p_at timestamptz, p_requested text default null) returns uuid language sql as $$
  insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani,
    withdrawal_consent_version, requested_provider_id)
  values (p_client::uuid, 'assembly', 'Montez un dulap', 'Str. Y 2', p_at, 3000, 240, 'B2-1.0', p_requested::uuid)
  returning id $$;

-- 1: accepted by P, starts now (check-in on time). 2: accepted by P, starts tomorrow. 3: asked of P directly.
-- 4: P checked in 1h late (done). 5: paid out by P, reviewed by A.
select set_config('t.t1', pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now())::text, true);
select set_config('t.t2', pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now() + interval '1 day')::text, true);
select set_config('t.t3', pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now() + interval '1 day',
  '00000000-0000-0000-0000-0000000000c4')::text, true);
select set_config('t.t4', pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now())::text, true);
select set_config('t.t5', pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now())::text, true);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c4', status = 'accepted'
  where id in (current_setting('t.t1')::uuid, current_setting('t.t2')::uuid);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c4', status = 'done', done_at = now(),
  checked_in_at = scheduled_at + interval '1 hour' where id = current_setting('t.t4')::uuid;
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c4', status = 'paid_out', done_at = now()
  where id = current_setting('t.t5')::uuid;
insert into public.reviews (task_id, author_id, stars) values (current_setting('t.t5')::uuid, '00000000-0000-0000-0000-0000000000a4', 1);
insert into storage.objects (bucket_id, name) values ('checkins', current_setting('t.t1') || '/sosire.jpg'),
  ('checkins', current_setting('t.t2') || '/sosire.jpg');

select is((select count(*)::int from public.notifications where title like '%îți cere ajutorul'), 1,
  'a direct request notifies only the asked provider');
select is((select user_id from public.notifications where title like '%îți cere ajutorul'),
  '00000000-0000-0000-0000-0000000000c4'::uuid, '…and it is P');

set local role authenticated;

-- Direct request: P sees it, Q doesn't for 2 hours.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select is((select count(*)::int from public.tasks where id = current_setting('t.t3')::uuid), 0, 'other provider cannot see a direct request');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select is((select count(*)::int from public.tasks where id = current_setting('t.t3')::uuid), 1, 'asked provider sees it');

-- Check-in.
select throws_ok(format($$ select public.check_in('%s', '%s/sosire.jpg') $$, current_setting('t.t2'), current_setting('t.t2')),
  'P0001', 'Check-in-ul se face cel mai devreme cu 2 ore înainte de task', 'no check-in a day early');
select throws_ok(format($$ select public.check_in('%s', '%s/alta.jpg') $$, current_setting('t.t1'), current_setting('t.t1')),
  'P0001', 'Fă o poză la sosire', 'no check-in without the photo');
select lives_ok(format($$ select public.check_in('%s', '%s/sosire.jpg') $$, current_setting('t.t1'), current_setting('t.t1')),
  'provider checks in with a photo');
select throws_ok(format($$ select public.check_in('%s', '%s/sosire.jpg') $$, current_setting('t.t1'), current_setting('t.t1')),
  'P0001', 'Ai făcut deja check-in', 'only one check-in');
select is((public.public_profile('00000000-0000-0000-0000-0000000000c4') ->> 'on_time_pct')::int, 50,
  'one on time, one late → 50% on time');
select throws_ok($$ select public.admin_set_provider('00000000-0000-0000-0000-0000000000c4', true, true) $$,
  '42501', null, 'a provider cannot tick badges');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select throws_ok(format($$ select public.check_in('%s', '%s/sosire.jpg') $$, current_setting('t.t2'), current_setting('t.t2')),
  'P0001', 'Doar prestatorul task-ului poate face check-in', 'another provider cannot check in');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is((select count(*)::int from public.notifications where title = 'Prestatorul a ajuns'), 1, 'client is told the provider arrived');
select throws_ok($$ select pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now() + interval '1 hour',
  '00000000-0000-0000-0000-0000000000a4') $$, 'P0001', 'Nu-ți poți cere ajutor ție', 'cannot ask yourself');
select throws_ok($$ select pg_temp.new_task('00000000-0000-0000-0000-0000000000a4', now() + interval '1 hour',
  '00000000-0000-0000-0000-0000000000b4') $$, 'P0001', 'Prestatorul nu poate primi cereri acum', 'cannot ask a non-provider');

-- Admin.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated"}';
select lives_ok($$ select public.admin_set_provider('00000000-0000-0000-0000-0000000000b4', true, true) $$, 'admin ticks badges');

reset role;
select ok((select id_verified and record_checked_at is not null from public.profiles where id = '00000000-0000-0000-0000-0000000000b4'),
  'identity and record badges are set');

-- After 2 hours the direct request is public.
update public.tasks set created_at = now() - interval '3 hours' where id = current_setting('t.t3')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select is((select count(*)::int from public.tasks where id = current_setting('t.t3')::uuid), 1, 'direct request is public after 2h');

-- Suspension.
reset role;
update public.profiles set banned_at = now(), banned_reason = 'test' where id in
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000c4');
update public.reviews set hidden_at = now() where task_id = current_setting('t.t5')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}';
select throws_ok($$ select pg_temp.new_task('00000000-0000-0000-0000-0000000000b4', now() + interval '1 hour') $$,
  'P0001', 'Contul tău e suspendat', 'a suspended client cannot post');
select is((select count(*)::int from public.tasks where status = 'open'), 0, 'a suspended provider sees no open tasks');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok(format($$ insert into public.messages (task_id, sender_id, body) values ('%s', '00000000-0000-0000-0000-0000000000c4', 'salut') $$,
  current_setting('t.t1')), '42501', null, 'a suspended user cannot write in chat');

-- Hidden review: not shown, not counted. (Q's profile: P is banned so their profile is hidden altogether.)
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}';
select is(public.public_profile('00000000-0000-0000-0000-0000000000c4'), null, 'a suspended user has no public profile');
reset role;
update public.profiles set banned_at = null where id = '00000000-0000-0000-0000-0000000000c4';
select is((public.public_profile('00000000-0000-0000-0000-0000000000c4') ->> 'reviews_count')::int, 0,
  'a hidden review is not shown or counted');

select * from finish();
rollback;
