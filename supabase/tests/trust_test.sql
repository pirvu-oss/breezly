begin;
select plan(15);

-- A: client, P: provider, S: stranger, H: hard-working provider (10 paid-out tasks).
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a2', '+40700000011'),
  ('00000000-0000-0000-0000-0000000000c2', '+40700000012'),
  ('00000000-0000-0000-0000-0000000000e2', '+40700000013'),
  ('00000000-0000-0000-0000-0000000000f2', '+40700000014');
update public.profiles set full_name = 'Ana Popescu' where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set full_name = 'Ion Ionescu', is_provider = true, id_verified = true, payouts_enabled = true
  where id in ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f2');

-- Tasks are inserted open (the insert guard demands it) and then moved on as the service role would.
create temp table t_ids (n int, id uuid);
insert into t_ids select n, gen_random_uuid() from generate_series(1, 12) n;
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  select id, '00000000-0000-0000-0000-0000000000a2', 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0'
  from t_ids;
-- 1: paid out by P. 2: accepted by P. 3: paid out by P, done 20 days ago. 4..12 (9 tasks) + 1 more below: paid out by H.
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c2', status = 'paid_out', done_at = now()
  where id = (select id from t_ids where n = 1);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c2', status = 'accepted'
  where id = (select id from t_ids where n = 2);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c2', status = 'paid_out', done_at = now() - interval '20 days'
  where id = (select id from t_ids where n = 3);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000f2', status = 'paid_out', done_at = now()
  where id in (select id from t_ids where n >= 4);
select count(set_config('t.t' || n, id::text, true)) from t_ids;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$ insert into public.reviews (task_id, author_id, stars, body)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000a2', 5, 'Foarte de treabă') $$, 'client reviews provider after payout');
select is((select subject_id from public.reviews where task_id = current_setting('t.t1')::uuid),
  '00000000-0000-0000-0000-0000000000c2'::uuid, 'subject is set to the other party');
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000a2', 4) $$, '23505', null, 'second review on the same task fails');
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t2')::uuid, '00000000-0000-0000-0000-0000000000a2', 4) $$, 'P0001', null, 'review before done fails');
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t3')::uuid, '00000000-0000-0000-0000-0000000000a2', 4) $$, 'P0001', null, 'review after 14 days fails');
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t4')::uuid, '00000000-0000-0000-0000-0000000000a2', 6) $$, '23514', null, '6 stars fails');
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000c2', 1) $$, '42501', null, 'cannot review in someone else''s name');
select throws_ok($$ update public.profiles set record_checked_at = now() where id = '00000000-0000-0000-0000-0000000000a2' $$,
  '42501', null, 'user cannot set own criminal-record badge');

-- Provider reviews the client back.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select lives_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000c2', 5) $$, 'provider reviews client');

-- Stranger
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select throws_ok($$ insert into public.reviews (task_id, author_id, stars)
  values (current_setting('t.t4')::uuid, '00000000-0000-0000-0000-0000000000e2', 1) $$, 'P0001', null, 'stranger cannot review');
select is((select public.public_profile('00000000-0000-0000-0000-0000000000c2') ->> 'name'), 'Ion I.', 'public name is first name + initial');
select ok((select public.public_profile('00000000-0000-0000-0000-0000000000c2')::text not like '%40700%'), 'public profile has no phone');
select is((select (public.public_profile('00000000-0000-0000-0000-0000000000c2') ->> 'rating')::numeric), 5.0, 'rating is the average');

-- H: 9 paid-out tasks with 5 stars → not yet hard-working; the 10th earns the badge.
reset role;
insert into public.reviews (task_id, author_id, stars)
  select id, '00000000-0000-0000-0000-0000000000a2', 5 from t_ids where n >= 4;
select ok(not (public.public_profile('00000000-0000-0000-0000-0000000000f2') -> 'badges') ? 'albina_harnica', 'no badge at 9 tasks');
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000f2', status = 'paid_out', done_at = now()
  where id = current_setting('t.t2')::uuid;
select ok((public.public_profile('00000000-0000-0000-0000-0000000000f2') -> 'badges') ? 'albina_harnica', 'badge at 10 tasks rated 4.5+');

select * from finish();
rollback;
