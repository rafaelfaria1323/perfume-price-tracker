-- A search, what is followed and the alerts say the perfume's scent family; what
-- is followed also says which shop is the cheapest.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a');
insert into perfumes (id, name, concentration, match_key, info) overriding system value values
  (1, 'Known', 'parfum', 'known', '{"family": "Sunlit Citrus"}'),
  (2, 'Unknown', 'parfum', 'unknown', null);
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'bottle', 1),
  (2, 'cheprofumo', 'https://www.cheprofumo.com/b', 'b', 'tester', 1);
insert into offers (id, shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
  overriding system value values
  (1, 1, 'a', 80, 'bottle', 9000, true, now()), (2, 2, 'b', 80, 'tester', 7000, true, now());
insert into follows (user_id, perfume_id, target_cents) values
  ('00000000-0000-0000-0000-00000000000a', 1, 7500), ('00000000-0000-0000-0000-00000000000a', 2, null);
do $$ begin
  assert make_alerts() = 1;
  assert (select family = 'Sunlit Citrus' and lowest_cents = 7000 from search_perfumes('known') where id = 1);
  assert (select family is null and lowest_cents is null from search_perfumes('unknown') where id = 2);
  assert (select family = 'Sunlit Citrus' and lowest_shop_name = 'Che Profumo' and lowest_type = 'tester'
    from my_follows where perfume_id = 1);
  assert (select family is null and lowest_shop_name is null from my_follows where perfume_id = 2);
  assert (select family = 'Sunlit Citrus' from my_alerts);
end $$;
do $$ begin
  assert not has_function_privilege('anon', 'search_perfumes(text, int)', 'execute');
  assert has_function_privilege('authenticated', 'search_perfumes(text, int)', 'execute');
  assert has_table_privilege('authenticated', 'my_follows', 'select');
  assert has_table_privilege('authenticated', 'my_alerts', 'select');
end $$;
