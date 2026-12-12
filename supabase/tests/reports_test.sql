begin;
select plan(17);

-- A: client who reports, P: provider, S: stranger, M: admin.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a5', '+40700000041'),
  ('00000000-0000-0000-0000-0000000000c5', '+40700000042'),
  ('00000000-0000-0000-0000-0000000000e5', '+40700000043'),
  ('00000000-0000-0000-0000-0000000000f5', '+40700000044');
update public.profiles set is_provider = true, id_verified = true, payouts_enabled = true where id = '00000000-0000-0000-0000-0000000000c5';
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-0000000000f5';
insert into public.provider_tax_info (user_id, legal_name, cnp, address, birth_date)
  values ('00000000-0000-0000-0000-0000000000c5', 'Ion Ionescu', '1900101123456', 'Str. X 1, București', '1990-01-01');

create function pg_temp.new_task(p_client text, p_labor int) returns uuid language sql as $$
  insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values (p_client::uuid, 'assembly', 'Montez un dulap', 'Str. Y 2', now() + interval '1 day', p_labor, round(p_labor * 0.08), 'B2-1.0')
  returning id $$;
-- 1, 4, 5: paid out by P. 2: accepted by P. 3: P's own open task as a client.
select set_config('t.t' || n, pg_temp.new_task(case when n = 3 then '00000000-0000-0000-0000-0000000000c5'
  else '00000000-0000-0000-0000-0000000000a5' end, 1000 * (n + 2))::text, true) from generate_series(1, 5) n;
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c5', status = 'paid_out', done_at = now()
  where id in (current_setting('t.t1')::uuid, current_setting('t.t4')::uuid, current_setting('t.t5')::uuid);
update public.tasks set provider_id = '00000000-0000-0000-0000-0000000000c5', status = 'accepted' where id = current_setting('t.t2')::uuid;
insert into public.reviews (task_id, author_id, stars, body)
  values (current_setting('t.t1')::uuid, '00000000-0000-0000-0000-0000000000c5', 1, 'jignire');
insert into public.messages (task_id, sender_id, body)
  values (current_setting('t.t2')::uuid, '00000000-0000-0000-0000-0000000000c5', 'plătește-mă cash pe IBAN');
-- DAC7: t1 labour + receipt in November; t4 at 01:30 on 1 Oct Romanian time (Q4); t5 at 23:00 on 30 Sep (Q3).
insert into public.ledger_entries (task_id, kind, amount_bani, stripe_object_id, created_at) values
  (current_setting('t.t1')::uuid, 'labor_transfer', 3000, 'tr_1', '2026-11-15 10:00+00'),
  (current_setting('t.t1')::uuid, 'receipt_transfer', 18750, 'tr_2', '2026-11-15 10:00+00'),
  (current_setting('t.t4')::uuid, 'labor_transfer', 6000, 'tr_3', '2026-09-30 22:30+00'),
  (current_setting('t.t5')::uuid, 'labor_transfer', 7000, 'tr_4', '2026-09-30 20:00+00');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}';
select lives_ok(format($$ insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values ('00000000-0000-0000-0000-0000000000a5', 'review', '%s/00000000-0000-0000-0000-0000000000c5', 'abuz', 'mă jignește') $$,
  current_setting('t.t1')), 'client reports a review');
select lives_ok(format($$ insert into public.reports (reporter_id, target_type, target_id, reason)
  values ('00000000-0000-0000-0000-0000000000a5', 'message', '%s', 'frauda') $$,
  (select id from public.messages where task_id = current_setting('t.t2')::uuid)), 'client reports a message');
select throws_ok($$ insert into public.reports (reporter_id, target_type, target_id, reason)
  values ('00000000-0000-0000-0000-0000000000e5', 'user', 'x', 'spam') $$, '42501', null, 'cannot report in someone else''s name');
select is((select count(*)::int from public.reports), 2, 'reporter sees own reports');
select throws_ok($$ select public.resolve_report(1, 'dismiss', 'nu e nimic aici') $$, '42501', null, 'user cannot resolve reports');
select throws_ok($$ select * from public.dac7_report(2026, 4) $$, '42501', null, 'user cannot read DAC7 data');
select is(jsonb_array_length(public.my_data() -> 'tasks'), 4, 'my data has my tasks');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select is((select count(*)::int from public.reports), 0, 'the reported person cannot see who reported them');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}';
select is(jsonb_array_length(public.my_data() -> 'tasks'), 0, 'my data has nobody else''s tasks');

-- Admin decides.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f5","role":"authenticated"}';
select throws_ok(format($$ select public.resolve_report(%s, 'hide_review', 'scurt') $$,
  (select id from public.reports where target_type = 'review')), 'P0001', 'Scrie motivarea (minim 10 caractere)', 'a decision needs reasons');
select lives_ok(format($$ select public.resolve_report(%s, 'hide_review', 'Recenzia conține insulte (Termeni, art. 11).') $$,
  (select id from public.reports where target_type = 'review')), 'admin hides the review');
select lives_ok(format($$ select public.resolve_report(%s, 'ban_user', 'Ai cerut plata în afara aplicației.') $$,
  (select id from public.reports where target_type = 'message')), 'admin suspends the sender');
select throws_ok(format($$ select public.resolve_report(%s, 'dismiss', 'încă o dată, din greșeală') $$,
  (select id from public.reports where target_type = 'message')), 'P0001', 'Raportarea a fost deja rezolvată', 'decided once');
select results_eq($$ select tasks_paid, income_bani, fees_bani from public.dac7_report(2026, 4) $$,
  $$ values (2, 9000::bigint, 720::bigint) $$, 'DAC7 Q4: labour only, Romanian quarter limits');

reset role;
select ok((select hidden_at is not null from public.reviews where task_id = current_setting('t.t1')::uuid), 'review is hidden');
select ok((select banned_at is not null from public.profiles where id = '00000000-0000-0000-0000-0000000000c5')
  and (select status = 'cancelled' from public.tasks where id = current_setting('t.t3')::uuid), 'sender suspended, their open task cancelled');
select results_eq($$ select user_id, title from public.notifications
    where title in ('Am analizat raportarea ta', 'Recenzia ta a fost ascunsă', 'Contul tău a fost suspendat') order by id $$,
  $$ values ('00000000-0000-0000-0000-0000000000c5'::uuid, 'Recenzia ta a fost ascunsă'), ('00000000-0000-0000-0000-0000000000a5'::uuid, 'Am analizat raportarea ta'),
            ('00000000-0000-0000-0000-0000000000c5'::uuid, 'Contul tău a fost suspendat'), ('00000000-0000-0000-0000-0000000000a5'::uuid, 'Am analizat raportarea ta') $$,
  'reporter and affected user are told');

select * from finish();
rollback;
