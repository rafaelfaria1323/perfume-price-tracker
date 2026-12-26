-- The fifth shop: its 20 € of delivery are always counted, and its own turn.
do $$
declare page bigint;
begin
  assert claim_fetch('acque') = 0, 'it has its own turn';
  perform save_catalogue('acque', '[
    {"url": "https://acqueprofumeria.it/products/night", "title": "Hugo Boss Bottled Night",
     "match_key": "boss bottled hugo night", "gender": "m", "concentration": "eau de toilette",
     "offer_type": "tester"}]');
  select id into strict page from shop_products;
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "tester", "contents": "no cap", "price_cents": 5990, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 200, "offer_type": "bottle", "contents": null, "price_cents": 30000, "in_stock": true}]',
    true, 'Hugo Boss', 'Bottled Night');
  assert (select array_agg(total_cents order by size_ml) from perfume_offers) = '{7990,32000}';
  assert (select array_agg(distinct shop_name) from perfume_offers) = '{Acque Profumeria}';
end $$;
