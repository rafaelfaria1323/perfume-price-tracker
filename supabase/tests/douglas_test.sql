-- The thirteenth shop: its own turn, and one perfume with the others.
do $$
declare perfume bigint; found integer;
begin
  assert claim_fetch('douglas') = 0, 'its own turn';
  perform save_catalogue('perfumesclub', '[
    {"url": "https://www.perfumesclub.pt/pt/paco-rabanne/invictus-eau-de-toilette-vaporizador/p_1/",
     "title": "Rabanne Invictus", "match_key": "invictus rabanne", "gender": "m",
     "concentration": "eau de toilette", "offer_type": "bottle"}]');
  perform save_catalogue('douglas', '[
    {"url": "https://www.douglas.pt/p/rabanne-invictus-eau-de-toilette-1301323",
     "title": "Rabanne Invictus", "match_key": "invictus rabanne", "gender": "",
     "concentration": "eau de toilette", "offer_type": "bottle"}]');
  select min(perfume_id), count(distinct perfume_id) into perfume, found
    from shop_products where shop_id in ('perfumesclub', 'douglas');
  assert found = 1, 'one perfume';
  -- Two sizes, and one barcode: the page tells only its own.
  perform save_page(p.id, '[
    {"sku": "1287833", "gtin": null, "size_ml": 30, "offer_type": "bottle", "contents": null,
     "price_cents": 4399, "in_stock": true},
    {"sku": "1301323", "gtin": "3349668680986", "size_ml": 100, "offer_type": "bottle", "contents": null,
     "price_cents": 7599, "in_stock": true}]', true, 'Rabanne', 'Invictus')
    from shop_products p where p.shop_id = 'douglas';
  assert (select array_agg(size_ml || ' ' || shop_name order by price_cents)
    = '{"30 Douglas","100 Douglas"}'
    from perfume_offers where perfume_id = perfume), 'its offers';
end $$;
