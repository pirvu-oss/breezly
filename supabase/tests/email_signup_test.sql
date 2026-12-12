begin;
select plan(5);

-- E: email signup with a valid typed phone, B: email signup with a bad phone, S: SMS signup.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000006e1', 'e@test.ro', '{"phone":"+40721234567"}'),
  ('00000000-0000-0000-0000-0000000006e2', 'b@test.ro', '{"phone":"0721 junk"}');
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000006e3', '40721000000');

select is((select phone from public.profiles where id = '00000000-0000-0000-0000-0000000006e1'), '+40721234567',
  'typed phone is saved on the profile');
select is((select phone from public.profiles where id = '00000000-0000-0000-0000-0000000006e2'), null,
  'a malformed typed phone is dropped');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000006e2","role":"authenticated"}';
select ok(not (public.public_profile('00000000-0000-0000-0000-0000000006e1') -> 'badges') ? 'telefon',
  'an unverified typed phone earns no telefon badge');
select ok((public.public_profile('00000000-0000-0000-0000-0000000006e3') -> 'badges') ? 'telefon',
  'an SMS-verified phone keeps the telefon badge');
select throws_ok($$ select public.phone_verified('00000000-0000-0000-0000-0000000006e1') $$, '42501', null,
  'clients cannot probe auth.users through phone_verified');

select * from finish();
rollback;
