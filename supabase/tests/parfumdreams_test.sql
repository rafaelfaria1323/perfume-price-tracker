-- Delivery to Portugal: 5.95 €, free from 49 €.
do $$
declare page bigint; perfume bigint;
begin
  assert claim_fetch('parfumdreams') = 0, 'it has its own turn';
  perform save_catalogue('parfumdreams', '[
    {"url": "https://www.parfumdreams.pt/Rabanne/Fragrancias-de-mulher/Fame/Eau-de-Parfum-Spray/index_1.aspx",
     "title": "Rabanne Fame", "match_key": "fame rabanne", "gender": "w",
     "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select id, perfume_id into page, perfume from shop_products where shop_id = 'parfumdreams';
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 30, "offer_type": "bottle", "contents": null, "price_cents": 4899, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 50, "offer_type": "bottle", "contents": null, "price_cents": 4900, "in_stock": true}]',
    true, 'Rabanne', 'Fame');
  assert (select array_agg(total_cents order by price_cents) = '{5494,4900}'
      and bool_and(shop_name = 'Parfumdreams') from perfume_offers where perfume_id = perfume), 'delivery';
end $$;
