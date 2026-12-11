insert into public.categories (id, name_ro, requires_receipt) values
  ('shopping', 'Cumpărături & Comisioane', true),
  ('assembly', 'Montaj & Mici reparații', false),
  ('cleaning', 'Curățenie & Ajutor în casă', false),
  ('pets', 'Plimbări animale & Pet care', false)
on conflict (id) do update set name_ro = excluded.name_ro, requires_receipt = excluded.requires_receipt;
