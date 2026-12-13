begin;
select plan(17);

-- A: client (dog owner), P: provider (walker), S: stranger.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a8', '+40700000081'),
  ('00000000-0000-0000-0000-0000000000b8', '+40700000082'),
  ('00000000-0000-0000-0000-0000000000c8', '+40700000083');
update public.profiles set full_name = 'Ion Ionescu', is_provider = true, id_verified = true, payouts_enabled = true
  where id = '00000000-0000-0000-0000-0000000000b8';
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a8', 'pets', 'Plimb câinele, 1h', 'Str. Y 2',
          now() + interval '1 hour', 3000, 240, 'B2-1.0');
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000b8', status = 'accepted'
  where id = '00000000-0000-0000-0000-00000000f001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select throws_ok($$ insert into public.task_track (task_id, lat, lng) values ('00000000-0000-0000-0000-00000000f001', 44.42, 26.12) $$,
  'P0001', 'Locația se trimite doar în timpul plimbării', 'no points before the walk starts');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated"}';
select throws_ok($$ select public.start_walk('00000000-0000-0000-0000-00000000f001') $$, 'P0001', null, 'a stranger cannot start the walk');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select lives_ok($$ select public.start_walk('00000000-0000-0000-0000-00000000f001') $$, 'provider starts the walk');
select lives_ok($$ select public.start_walk('00000000-0000-0000-0000-00000000f001') $$, 'starting twice is harmless');
-- Three points ~100 m apart going north (0.0009 deg latitude ~ 100.08 m).
select lives_ok($$ insert into public.task_track (task_id, lat, lng) values
  ('00000000-0000-0000-0000-00000000f001', 44.4200, 26.1200),
  ('00000000-0000-0000-0000-00000000f001', 44.4209, 26.1200),
  ('00000000-0000-0000-0000-00000000f001', 44.4218, 26.1200) $$, 'provider sends points during the walk');
select throws_ok($$ insert into public.task_track (task_id, lat, lng) values ('00000000-0000-0000-0000-00000000f001', 95, 26.12) $$,
  '23514', null, 'impossible coordinates are refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated"}';
select throws_ok($$ insert into public.task_track (task_id, lat, lng) values ('00000000-0000-0000-0000-00000000f001', 44.42, 26.12) $$,
  null, null, 'a stranger cannot send points');
select is((select count(*)::int from public.task_track where task_id = '00000000-0000-0000-0000-00000000f001'), 0,
  'a stranger cannot read the route');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select is((select count(*)::int from public.task_track where task_id = '00000000-0000-0000-0000-00000000f001'), 3,
  'the client sees the route live');
select throws_ok($$ select public.end_walk('00000000-0000-0000-0000-00000000f001') $$, 'P0001', null, 'only the provider ends the walk');
select lives_ok($$ insert into public.messages (task_id, sender_id, body, kind) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a8', 'Îmi trimiți o poză cu el?', 'photo_request') $$,
  'client asks for a photo');
select throws_ok($$ insert into public.messages (task_id, sender_id, body, kind) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a8', 'x', 'pay_me') $$, '23514', null, 'unknown message kinds are refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select ok(public.end_walk('00000000-0000-0000-0000-00000000f001') between 199 and 202, 'distance is the sum of the legs (~200 m)');
select throws_ok($$ insert into public.task_track (task_id, lat, lng) values ('00000000-0000-0000-0000-00000000f001', 44.42, 26.12) $$,
  'P0001', 'Locația se trimite doar în timpul plimbării', 'no points after the walk ended');
select throws_ok($$ select public.start_walk('00000000-0000-0000-0000-00000000f001') $$, 'P0001', 'Plimbarea s-a încheiat deja',
  'an ended walk cannot restart');

reset role;
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a8'
  and title in ('🐾 A început plimbarea', 'Plimbarea s-a încheiat')), 2, 'the owner is told when the walk starts and ends');
select is((select title from public.notifications where user_id = '00000000-0000-0000-0000-0000000000b8' order by id desc limit 1),
  '📸 Vecin îți cere o poză', 'the walker gets a photo-request push');
select * from finish();
rollback;
