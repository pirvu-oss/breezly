begin;
select plan(11);

-- A: client, P: provider, S: stranger.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a3', '+40700000021'),
  ('00000000-0000-0000-0000-0000000000c3', '+40700000022'),
  ('00000000-0000-0000-0000-0000000000e3', '+40700000023');
create temp table t_ids (n int, id uuid);
insert into t_ids select n, gen_random_uuid() from generate_series(1, 3) n;
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  select id, '00000000-0000-0000-0000-0000000000a3', 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0'
  from t_ids;
-- 1: accepted, 2: open, 3: paid out.
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c3', status = 'accepted' where id = (select id from t_ids where n = 1);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c3', status = 'paid_out', done_at = now() where id = (select id from t_ids where n = 3);
insert into public.messages (task_id, sender_id, body) select id, '00000000-0000-0000-0000-0000000000a3', 'Mulțumesc!' from t_ids where n = 3;
select count(set_config('t.t' || n, id::text, true)) from t_ids;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select lives_ok($$ insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000a3', 'Sunt acasă după 18') $$, 'client writes on accepted task');
select throws_ok($$ insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000c3', 'fals') $$, '42501', null, 'cannot write as someone else');
select throws_ok($$ insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t2')::uuid, '00000000-0000-0000-0000-0000000000a3', 'salut') $$, '42501', null, 'no chat before someone accepts');
select throws_ok($$ insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t3')::uuid, '00000000-0000-0000-0000-0000000000a3', 'încă ceva') $$, '42501', null, 'no writing after payout');
select is((select count(*)::int from public.messages where task_id = current_setting('t.t3')::uuid), 1, 'chat stays readable after payout');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select lives_ok($$ insert into public.messages (task_id, sender_id, image_path)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000c3', current_setting('t.t1') || '/poza.jpg') $$, 'provider sends a photo');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('chat', '%s/poza.jpg') $$, current_setting('t.t1')),
  'provider uploads chat photo');
select is((select count(*)::int from public.messages where task_id = current_setting('t.t1')::uuid), 2, 'provider reads the chat');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}';
select is((select count(*)::int from public.messages), 0, 'stranger reads nothing');
select throws_ok($$ insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000e3', 'salut') $$, '42501', null, 'stranger cannot write');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('chat', '%s/x.jpg') $$, current_setting('t.t1')),
  '42501', null, 'stranger cannot upload chat photo');

select * from finish();
rollback;
