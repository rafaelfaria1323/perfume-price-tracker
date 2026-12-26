-- Delivery to Portugal: 16.90 €, whatever the amount.
do $$
declare page bigint; perfume bigint;
begin
  assert claim_fetch('parfumgroup') = 0, 'it has its own turn';
  perform save_catalogue('parfumgroup', '[
    {"url": "https://parfumgroup.de/products/rabanne-fame-eau-de-parfum", "title": "Rabanne Fame",
     "match_key": "fame rabanne", "gender": "w", "concentration": "eau de parfum", "offer_type": "bottle"}]');
  select id, perfume_id into page, perfume from shop_products where shop_id = 'parfumgroup';
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 50, "offer_type": "bottle", "contents": null, "price_cents": 5000, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 50, "offer_type": "gift_set", "contents": "50 ml + 10 ml", "price_cents": 50000, "in_stock": true}]',
    true, 'Rabanne', 'Fame');
  assert (select array_agg(total_cents order by price_cents) = '{6690,51690}'
      and bool_and(shop_name = 'ParfumGroup') from perfume_offers where perfume_id = perfume), 'delivery';
end $$;
