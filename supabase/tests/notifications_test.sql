begin;
select plan(12);

-- A: client, P: verified provider, Q: verified provider deleting the account, U: unverified, S: stranger.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a4', '+40700000031'),
  ('00000000-0000-0000-0000-0000000000c4', '+40700000032'),
  ('00000000-0000-0000-0000-0000000000d4', '+40700000033'),
  ('00000000-0000-0000-0000-0000000000e4', '+40700000034'),
  ('00000000-0000-0000-0000-0000000000f4', '+40700000035');
update public.profiles set full_name = 'Ion Ionescu', is_provider = true, id_verified = true, payouts_enabled = true
  where id in ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000d4');
update public.profiles set deletion_requested_at = now() where id = '00000000-0000-0000-0000-0000000000d4';
update public.profiles set is_provider = true where id = '00000000-0000-0000-0000-0000000000e4';

insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000aaa4', '00000000-0000-0000-0000-0000000000a4', 'assembly', 'Montez un dulap', 'Str. Y 2',
          now() + interval '1 day', 3050, 244, 'B2-1.0');
select results_eq($$ select user_id from public.notifications $$,
  $$ values ('00000000-0000-0000-0000-0000000000c4'::uuid) $$, 'new task: only verified, active providers are told');
select is((select body from public.notifications), 'Montaj & Mici reparații · 30,50 lei', 'new task body has category and price');

delete from public.notifications;
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c4', status = 'accepted';
select results_eq($$ select user_id, title, body from public.notifications $$,
  $$ values ('00000000-0000-0000-0000-0000000000a4'::uuid, 'Task acceptat', 'Ion I. vine să te ajute.') $$, 'accepted: client is told');

delete from public.notifications;
update public.tasks set status = 'paid_out', done_at = now();
select results_eq($$ select user_id, title from public.notifications $$,
  $$ values ('00000000-0000-0000-0000-0000000000c4'::uuid, 'Bani primiți') $$, 'paid out: provider is told');

delete from public.notifications;
update public.tasks set status = 'accepted';
insert into public.messages (task_id, sender_id, body)
  values ('00000000-0000-0000-0000-00000000aaa4', '00000000-0000-0000-0000-0000000000c4', 'Ajung în 10 minute, codul de la interfon?');
select results_eq($$ select user_id from public.notifications where title like 'Mesaj nou%' $$,
  $$ values ('00000000-0000-0000-0000-0000000000a4'::uuid) $$, 'message: the other party is told');
select ok((select bool_and(body not like '%interfon%') from public.notifications), 'push never carries the message text');
select is(public.lei_text(2000), '20 lei', 'whole lei without decimals');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated"}';
select is((select count(*)::int from public.notifications), 0, 'stranger sees no one else''s notifications');
select throws_ok($$ insert into public.notifications (user_id, title, body) values ('00000000-0000-0000-0000-0000000000f4', 'x', 'y') $$,
  '42501', null, 'users cannot write notifications');
select lives_ok($$ select public.register_push_token('ExponentPushToken[abc]') $$, 'user registers a push token');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select lives_ok($$ select public.register_push_token('ExponentPushToken[abc]') $$, 'same phone, new account');
reset role;
select is((select user_id from public.push_tokens where token = 'ExponentPushToken[abc]'),
  '00000000-0000-0000-0000-0000000000a4'::uuid, 'token now belongs to the last account');

select * from finish();
rollback;
