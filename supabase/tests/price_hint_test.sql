begin;
select plan(2);
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000a1', '+40700000001');
insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  select '00000000-0000-0000-0000-0000000000a1', 'cleaning', 'Curățenie', 'Str. Y 2', now() + interval '1 day', l, l * 8 / 100, 'B2-1.0'
  from unnest(array[3000, 4000, 5000, 6000]) l;
update public.tasks set status = 'paid_out';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(public.price_hint('cleaning'), null, 'no hint under 5 paid tasks');
reset role;
insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000a1', 'cleaning', 'Curățenie', 'Str. Y 2', now() + interval '1 day', 9000, 720, 'B2-1.0');
update public.tasks set status = 'paid_out';
set local role authenticated;
select is(public.price_hint('cleaning'), '{"low": 4000, "high": 6000}'::jsonb, 'middle half of paid labour');
select * from finish();
rollback;
