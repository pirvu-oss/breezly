begin;
select plan(14);

-- A: client, B: stranger, C: client with no tasks, D: client with a paid-out task, E: client with an accepted task.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+40700000002'),
  ('00000000-0000-0000-0000-0000000000c1', '+40700000003'),
  ('00000000-0000-0000-0000-0000000000d1', '+40700000004'),
  ('00000000-0000-0000-0000-0000000000e1', '+40700000005');
update public.profiles set full_name = 'Nume Test';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$ insert into public.consents (user_id, kind, version) values
  ('00000000-0000-0000-0000-0000000000a1', 'terms', '1.0'),
  ('00000000-0000-0000-0000-0000000000a1', 'unusual_clauses', '1.0') $$, 'user saves own consents');
select throws_ok($$ insert into public.consents (user_id, kind, version) values
  ('00000000-0000-0000-0000-0000000000b1', 'terms', '1.0') $$, '42501', null, 'user cannot consent for someone else');
select throws_ok($$ insert into public.consents (user_id, kind, version, accepted_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'terms', '0.9', now() - interval '1 year') $$, '42501', null, 'user cannot backdate a consent');

select throws_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani)
  values ('00000000-0000-0000-0000-0000000000a1', 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240) $$,
  'P0001', null, 'task without withdrawal consent fails');
select lives_ok($$ insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000a1', 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0') $$,
  'task with withdrawal consent works');
select isnt((select withdrawal_consent_at from public.tasks limit 1), null, 'consent time is stamped by the database');

select lives_ok($$ select public.request_account_deletion() $$, 'user requests deletion');
reset role;
select isnt((select deletion_requested_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), null,
  'deletion is recorded');
select is((select status::text from public.tasks where client_id = '00000000-0000-0000-0000-0000000000a1'), 'cancelled',
  'open tasks are cancelled on deletion request');

-- Purge: C, D, E asked 15 days ago; A asked just now.
insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000d1', 'assembly', 'Task vechi', 'Str. Z 3', now() + interval '1 day', 3000, 240, 'B2-1.0'),
         ('00000000-0000-0000-0000-0000000000e1', 'assembly', 'Task activ', 'Str. Z 4', now() + interval '1 day', 3000, 240, 'B2-1.0');
update public.tasks set status = 'paid_out' where client_id = '00000000-0000-0000-0000-0000000000d1';
update public.tasks set status = 'accepted' where client_id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set deletion_requested_at = now() - interval '15 days'
  where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000e1');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$ select public.purge_deleted_accounts() $$, '42501', null, 'users cannot run the purge');
reset role;

select is(public.purge_deleted_accounts(), 2, 'purges the two due accounts without active tasks');
select is((select count(*)::int from auth.users where id = '00000000-0000-0000-0000-0000000000c1'), 0,
  'account without tasks is deleted');
select is((select row(full_name, phone)::text from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'), '(,)',
  'account with finished tasks is anonymised, task history kept');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'Nume Test',
  'account with an active task waits');

select * from finish();
rollback;
