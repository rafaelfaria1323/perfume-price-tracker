-- What the lowest price of a search is for: its type, its size, and whether
-- its delivery is known. A tester must not look like a normal bottle.
update shops set delivery_cents = null, free_delivery_from_cents = null where id = 'primor';
update shops set delivery_cents = 300, free_delivery_from_cents = 3500 where id = 'pc';
insert into perfumes (id, name, concentration, match_key) overriding system value values
  (1, 'Dior Sauvage', 'eau de toilette', 'dior sauvage'),
  (2, 'Dior Homme', 'eau de toilette', 'dior homme');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'tester', 1),
  (2, 'pc', 'https://www.perfumesecompanhia.pt/b', 'b', 'bottle', 1);
insert into offers (shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at) values
  (1, 't100', 100, 'tester', 7000, true, now() - interval '200 days'),
  (1, 't60', 60, 'tester', 1000, false, now()),
  (2, 'b60', 60, 'bottle', 7500, true, now());

do $$
declare found record;
begin
  select * into strict found from search_perfumes('sauvage');
  assert found.lowest_cents = 7000 and found.lowest_type = 'tester'
    and found.lowest_size_ml = 100 and not found.lowest_delivery_known
    and found.lowest_checked_at = now() - interval '200 days', found::text;

  update offers set in_stock = false where sku = 't100';
  select * into strict found from search_perfumes('sauvage');
  assert found.lowest_cents = 7500 and found.lowest_type = 'bottle'
    and found.lowest_size_ml = 60 and found.lowest_delivery_known, found::text;

  select * into strict found from search_perfumes('homme');
  assert found.lowest_cents is null and found.lowest_type is null
    and found.lowest_size_ml is null and found.lowest_delivery_known is null
    and found.lowest_checked_at is null, 'no price yet';
end $$;

do $$ begin
  assert not has_function_privilege('anon', 'search_perfumes(text, int)', 'execute');
  assert has_function_privilege('authenticated', 'search_perfumes(text, int)', 'execute');
end $$;
