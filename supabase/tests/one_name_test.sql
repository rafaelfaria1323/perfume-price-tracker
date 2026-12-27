-- The perfumes saved under several names are joined by their migration, run
-- here again on such rows (tool/db_test.sh runs from the root).
insert into public.perfumes (id, brand, name, concentration, match_key, gender)
  overriding system value values
  (901, null, 'Hermes Presente Terre Dhermes', 'parfum', 'dhermes hermes presente terre', ''),
  (902, 'Hermès', 'Terre Dhermes', 'parfum', 'dhermes hermes terre', 'm'),
  (903, null, 'Davidoff Cool Water For Men', 'eau de toilette', 'cool davidoff for men water', ''),
  (904, null, 'Davidoff Cool Water Man', 'eau de toilette', 'cool davidoff man water', 'm'),
  (905, null, 'Davidoff Cool Water', 'eau de toilette', 'cool davidoff water', 'm'),
  (906, null, 'Davidoff Cool Water', 'eau de toilette', 'cool davidoff water', 'w'),
  (907, null, 'Versace Man', 'eau de toilette', 'man versace', ''),
  (908, null, 'Versace pour Homme', 'eau de toilette', 'homme pour versace', 'm'),
  -- For women, though no shop here says so.
  (909, null, 'Bond No 9 The Scent of Peace', 'eau de parfum', '9 bond no of peace scent the', ''),
  (910, null, 'Bond No 9 The Scent of Peace For Him', 'eau de parfum', '9 bond for him no of peace scent the', ''),
  (911, null, 'Montale Paris So Amber', 'eau de parfum', 'amber montale paris so', ''),
  (912, null, 'Montale Paris So Amber Unissex', 'eau de parfum', 'amber montale paris so unissex', ''),
  (913, null, 'Jimmy Choo Rose Passion Set de Regalo', 'eau de parfum', 'choo jimmy passion regalo rose set', ''),
  (914, null, 'Armani de Natal Armani Code', 'parfum', 'armani code natal', '');
insert into public.shop_products (shop_id, url, title, offer_type, perfume_id)
  select 'primor', 'https://pt.primor.eu/' || id, case id when 902 then 'Hermes Terre Dhermes' else name end,
    case when id in (901, 914) then 'gift_set' else 'bottle' end::public.offer_type, id
  from public.perfumes;
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001');
insert into public.follows (user_id, perfume_id) values ('00000000-0000-0000-0000-000000000001', 904);

\i supabase/migrations/20270116000001_one_name.sql

do $$
declare left_over text;
begin
  select string_agg(format('%s %s=%s %s', id, name, match_key, gender), E'\n' order by id) into left_over
    from public.perfumes;
  assert left_over = E'902 Terre Dhermes=dhermes hermes terre m'
    '\n905 Davidoff Cool Water=cool davidoff water m'
    '\n906 Davidoff Cool Water=cool davidoff water w'
    '\n907 Versace Man=men versace m'
    '\n908 Versace pour Homme=homme versace m'
    '\n909 Bond No 9 The Scent of Peace=9 bond no peace scent the '
    '\n910 Bond No 9 The Scent of Peace For Him=9 bond no peace scent the|m m'
    '\n911 Montale Paris So Amber=amber montale paris so '
    '\n913 Jimmy Choo Rose Passion=choo jimmy passion rose '
    '\n914 Armani Code=armani code ', left_over;
  assert (select brand from public.perfumes where id = 902) = 'Hermès';
  assert (select count(*) from public.shop_products) = 14, 'no shop is lost';
  assert (select count(*) from public.shop_products where perfume_id = 905) = 3;
  assert (select perfume_id from public.follows) = 905, 'who followed it still does';
  assert (select offer_type from public.shop_products where perfume_id = 913) = 'gift_set';
end $$;

-- A new address finds its perfume by the same rules. (The migration above put
-- back its own save_catalogue(): a later one that changes it tests its own.)
insert into public.perfumes (id, name, concentration, match_key, gender) overriding system value values
  (920, 'Versace Eros', 'eau de parfum', 'eros versace', 'm'),
  (921, 'Versace Eros pour Femme', 'eau de parfum', 'eros versace|w', 'w');
select public.save_catalogue('druni', '[
  {"url": "https://x/1", "title": "Davidoff Cool Water Men", "match_key": "cool davidoff water|m", "gender": "m", "concentration": "eau de toilette", "offer_type": "bottle"},
  {"url": "https://x/2", "title": "Bond No 9 The Scent of Peace", "match_key": "9 bond no peace scent the", "gender": "m", "concentration": "eau de parfum", "offer_type": "bottle"},
  {"url": "https://x/4", "title": "Versace Eros", "match_key": "eros versace", "gender": "", "concentration": "eau de parfum", "offer_type": "bottle"},
  {"url": "https://x/3", "title": "Montale Paris So Amber For Men", "match_key": "amber montale paris so|m", "gender": "m", "concentration": "eau de parfum", "offer_type": "bottle"}]');
do $$
begin
  assert (select perfume_id from public.shop_products where url = 'https://x/1') = 905;
  assert (select perfume_id from public.shop_products where url = 'https://x/2') = 910,
    'the one for him, not the one for nobody in particular';
  assert (select perfume_id from public.shop_products where url = 'https://x/3') <> 911, 'may be another';
  assert (select perfume_id from public.shop_products where url = 'https://x/4') not in (920, 921),
    'his or hers, nobody says';
end $$;
