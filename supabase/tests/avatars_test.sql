begin;
select plan(9);

-- U: person with a photo, X: someone else, M: admin.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a7', '+40700000071'),
  ('00000000-0000-0000-0000-0000000000b7', '+40700000072'),
  ('00000000-0000-0000-0000-0000000000c7', '+40700000073');
update public.profiles set full_name = 'Ana Pop' where id = '00000000-0000-0000-0000-0000000000a7';
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-0000000000c7';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}';
select throws_ok($$ select public.set_avatar('00000000-0000-0000-0000-0000000000b7/x.jpg') $$, 'P0001', 'Poză invalidă',
  'cannot point the profile at someone else''s folder');
select throws_ok($$ select public.set_avatar('00000000-0000-0000-0000-0000000000a7/../b7/x.jpg') $$, 'P0001', 'Poză invalidă',
  'no path tricks');
select lives_ok($$ select public.set_avatar('00000000-0000-0000-0000-0000000000a7/1.jpg') $$, 'own folder works');
select is((select avatar_status from public.profiles where id = '00000000-0000-0000-0000-0000000000a7'), 'pending', 'new photo waits for review');
select is(public.public_profile('00000000-0000-0000-0000-0000000000a7')->>'avatar_path', null, 'pending photo is not public');
select throws_ok($$ select public.review_avatar('00000000-0000-0000-0000-0000000000a7', true) $$, 'P0001', null,
  'only an admin reviews photos');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c7","role":"authenticated"}';
select public.review_avatar('00000000-0000-0000-0000-0000000000a7', true);
select is(public.public_profile('00000000-0000-0000-0000-0000000000a7')->>'avatar_path',
  '00000000-0000-0000-0000-0000000000a7/1.jpg', 'approved photo is public');
select ok(public.public_profile('00000000-0000-0000-0000-0000000000a7')->'badges' ? 'poza', 'approved photo gives the badge');

reset role;
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a7'
  and title = 'Poza ta de profil e verificată'), 1, 'owner is told the photo was approved');
select * from finish();
rollback;
