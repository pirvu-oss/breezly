begin;
select plan(2);
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'), ('00000000-0000-0000-0000-0000000000b1', '+40700000002');
insert into public.tasks (client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-0000000000a1', 'assembly', 'Gata', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0');
update public.tasks set status = 'paid_out', provider_id = '00000000-0000-0000-0000-0000000000b1';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(public.my_honey(), '{"honey": 10, "level": "Albină", "next": 9}'::jsonb, 'provider earns 10 per paid task');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(public.my_honey() ->> 'honey', '10', 'client earns 10 per paid task');
select * from finish();
rollback;
