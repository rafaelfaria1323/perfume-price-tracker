insert into perfumes (id, name, concentration, match_key) overriding system value values (1, 'X', 'parfum', 'x');
insert into shop_products (id, shop_id, url, title, offer_type, perfume_id) overriding system value values
  (1, 'primor', 'https://pt.primor.eu/a.html', 'a', 'bottle', 1),
  (2, 'pc', 'https://www.perfumesecompanhia.pt/b', 'b', 'bottle', 1);
insert into offers (shop_product_id, sku, size_ml, offer_type, price_cents, in_stock, checked_at) values
  (1, 'cheap', 30, 'bottle', 2000, true, now()), (1, 'dear', 80, 'bottle', 2500, true, now()),
  (2, 'cheap', 30, 'bottle', 2000, true, now()), (2, 'dear', 80, 'bottle', 3500, true, now());
do $$
declare totals text;
begin
  select string_agg(coalesce(total_cents::text, 'unknown'), ' ' order by shop_id desc, price_cents)
    into totals from perfume_offers;
  assert totals = 'unknown 2500 2300 3500', totals;
  assert (select array_agg(id) from shops where delivery_checked_on is null) = '{cheprofumo}', 'known by hand';
end $$;
