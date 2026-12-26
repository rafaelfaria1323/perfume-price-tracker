-- The eighth shop: its 16 € of delivery are always counted, and its own turn.
do $$
declare page bigint;
begin
  assert claim_fetch('almacen') = 0, 'it has its own turn';
  perform save_catalogue('almacen', '[
    {"url": "https://www.almacendeperfumesoutlet.com/hombre/h-b-bottled-edt-100-ml.html",
     "title": "Hugo Boss Bottled", "match_key": "boss bottled hugo", "gender": "",
     "concentration": "eau de toilette", "offer_type": "tester"}]');
  select id into strict page from shop_products;
  perform save_page(page, '[
    {"sku": "1", "gtin": null, "size_ml": 100, "offer_type": "tester", "contents": null, "price_cents": 4500, "in_stock": true},
    {"sku": "2", "gtin": null, "size_ml": 200, "offer_type": "bottle", "contents": null, "price_cents": 30000, "in_stock": true}]',
    true, 'Hugo Boss', 'Bottled');
  assert (select array_agg(total_cents order by size_ml) from perfume_offers) = '{6100,31600}';
  assert (select array_agg(distinct shop_name) from perfume_offers) = '{Almacén de Perfumes}';
end $$;
