-- Categories as data in a migration: `supabase db push` never runs seed.sql, so production had none.
-- Round 1 from docs/idei-categorii.md (no food delivery). Pharmacy keeps a receipt, like shopping.
insert into public.categories (id, name_ro, requires_receipt) values
  ('shopping', 'Cumpărături & Comisioane', true),
  ('assembly', 'Montaj & Mici reparații', false),
  ('cleaning', 'Curățenie & Ajutor în casă', false),
  ('pets', 'Plimbări animale & Pet care', false),
  ('pharmacy', 'Farmacie (fără rețetă)', true),
  ('parcels', 'Colete & Retururi', false),
  ('queue', 'Cozi ('queue', 'Stat la coadă & Acte', false) Acte', false),
  ('homecare', 'Plante & Casa în concediu', false)
on conflict (id) do update set name_ro = excluded.name_ro, requires_receipt = excluded.requires_receipt;
