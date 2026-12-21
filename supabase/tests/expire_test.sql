begin;
select plan(3);

insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000a1', '+40700000001');
insert into public.tasks (id, client_id, category_id, description, address, scheduled_at, labor_bani, fee_bani, withdrawal_consent_version) values
  ('00000000-0000-0000-0000-00000000ee01', '00000000-0000-0000-0000-0000000000a1', 'assembly', 'Vechi', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0'),
  ('00000000-0000-0000-0000-00000000ee02', '00000000-0000-0000-0000-0000000000a1', 'assembly', 'Nou', 'Str. Y 2', now() + interval '1 day', 3000, 240, 'B2-1.0');
update public.tasks set scheduled_at = now() - interval '2 hours' where id = '00000000-0000-0000-0000-00000000ee01';

select is(public.expire_open_tasks(), 1, 'one stale open task expires');
select is((select string_agg(status::text, ',' order by description) from public.tasks), 'open,expired', 'only the past one');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a1' and title = 'Task expirat'),
  'the client is told');

select * from finish();
rollback;
