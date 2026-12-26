-- No shop's delivery is counted: the dearer delivery does not matter, the price does.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a');
insert into perfumes (id, name, concentration, match_key) overriding system value values (1, 'X', 'parfum', 'x');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'bottle', 1),
  (2, 'cheprofumo', 'https://www.cheprofumo.com/b', 'b', 'bottle', 1);
insert into offers (id, shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at)
  overriding system value values
  (1, 1, 'a', 80, 'bottle', 9000, true, now()), (2, 2, 'b', 80, 'bottle', 8900, true, now());
insert into follows (user_id, perfume_id, target_cents)
  values ('00000000-0000-0000-0000-00000000000a', 1, 8900);
do $$
declare found record;
begin
  assert not exists (select from shops
    where delivery_cents is not null or free_delivery_from_cents is not null), 'no shop has a delivery cost';
  assert (select bool_and(delivery_cents is null and total_cents is null) from perfume_offers);
  select * into strict found from search_perfumes('x');
  assert found.lowest_cents = 8900 and not found.lowest_delivery_known, found::text;
  assert make_alerts() = 1, 'the price alone reaches the target';
  assert (select offer_id = 2 and total_cents = 8900 and not delivery_known from alerts);
  assert make_alerts() = 0, 'not twice';
end $$;
