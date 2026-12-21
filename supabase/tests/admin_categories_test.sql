begin;
select plan(3);
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'), ('00000000-0000-0000-0000-0000000000d1', '+40700000009');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-0000000000d1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$ select public.admin_set_category('pharmacy', false) $$, '42501', null, 'a normal user cannot');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select lives_ok($$ select public.admin_set_category('pharmacy', false) $$, 'the admin pauses Farmacie');
select is((select count(*)::int from public.categories where id = 'pharmacy'), 0, 'users no longer see it');
select * from finish();
rollback;
