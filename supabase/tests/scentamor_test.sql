-- Delivery to Portugal: 12.90 €, free from 250 €.
do $$
declare page bigint; perfume bigint;
begin
  assert claim_fetch('scentamor') = 0, 'it has its own turn';
  perform save_catalogue('scentamor', '[
    {"url": "https://www.scentamor.de/products/mind-games-blockade", "title": "Mind Games Blockade Extrait",
     "match_key": "blockade extrait games mind", "gender": "", "concentration": "parfum", "offer_type": "bottle"}]');
  select id, perfume_id into page, perfume from shop_products where shop_id = 'scentamor';
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 50, "offer_type": "bottle", "contents": null, "price_cents": 24999, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 100, "offer_type": "bottle", "contents": null, "price_cents": 25000, "in_stock": true}]',
    true, 'Mind Games', 'Blockade Extrait');
  assert (select array_agg(total_cents order by size_ml) = '{26289,25000}'
      and bool_and(shop_name = 'Scentamor') from perfume_offers where perfume_id = perfume), 'delivery';
end $$;
