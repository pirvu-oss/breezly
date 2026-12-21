begin;
select plan(1);
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+40700000001'), ('00000000-0000-0000-0000-0000000000b1', '+40700000002');
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version)
  values ('00000000-0000-0000-0000-00000000ff01', '00000000-0000-0000-0000-0000000000a1', 'assembly', 'Dulap', 'Str. Y 2',
          now() + interval '1 day', 3000, 240, 'B2-1.0');
update public.tasks set status = 'accepted', provider_id = '00000000-0000-0000-0000-0000000000b1';
update public.tasks set status = 'open', provider_id = null;
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a1'
  and title = 'Task-ul e din nou public'), 'the client hears when the provider backs out');
select * from finish();
rollback;
